import { apiClient, idempotencyHeader } from './apiClient';

export interface WalletTransaction {
  txnId: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  timestamp: string;
}

export interface WalletSummary {
  walletId: string;
  currency: string;
  currencySymbol?: string;
  balance: number;
  transactionCount: number;
  recentTransactions: WalletTransaction[];
}

export function getCurrencySymbol(currency = 'USD'): string {
  switch (currency?.toUpperCase()?.trim()) {
    case 'EUR': return '€';
    case 'GBP': return '£';
    case 'CAD': return 'CA$';
    case 'AUD': return 'A$';
    case 'JPY': return '¥';
    default: return '$';
  }
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  const symbol = getCurrencySymbol(currency);
  return `${symbol}${amount.toFixed(2)}`;
}

/** True for entries that add money to the wallet. */
export function isCreditTransaction(type: string): boolean {
  return /TOP_?UP|GRANT|REFUND|COMP|CREDIT|BONUS|GOODWILL|RECEIVED/.test(type);
}

export const walletService = {
  getWalletSummary: (): Promise<WalletSummary> => apiClient.get<WalletSummary>('/api/v1/wallet'),

  topUp: (amount: number, idempotencyKey: string): Promise<WalletTransaction> =>
    apiClient.post<WalletTransaction>(
      '/api/v1/wallet/topup',
      { amount, paymentMethod: 'CARD' },
      { headers: idempotencyHeader(idempotencyKey) }
    ),

  /** Courtesy credit to another customer's wallet. Needs MANAGE_THEATRE. */
  comp: (
    payload: { recipientEmail: string; amount: number; reason: string },
    idempotencyKey: string
  ): Promise<WalletTransaction> =>
    apiClient.post<WalletTransaction>('/api/v1/wallet/comp', payload, {
      headers: idempotencyHeader(idempotencyKey),
    }),

  /** Only possible while the balance is 0: the backend does not convert money. */
};
