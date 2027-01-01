import { apiClient, idempotencyHeader } from './apiClient';

export interface SplitUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  avatarUrl?: string;
  name?: string;
  fullName?: string;
}

export interface SplitGroup {
  id: string;
  name: string;
  description: string;
  members: SplitUser[];
  createdAt: string;
}

export interface UserShare {
  userId: string;
  userName: string;
  shareAmount: number;
  isPaid: boolean;
  paymentMethod?: string;
  paidAt?: string | null;
}

export interface SplitExpense {
  id: string;
  name: string;
  totalAmount: number;
  paidByUserId: string;
  paidByUserName: string;
  expenseType: string;
  groupId: string;
  referenceType?: string;
  referenceId?: string;
  shares: UserShare[];
  createdAt: string;
}

export interface SplitBalanceSummary {
  userId: string;
  totalPaidForOthers: number;
  totalOwedToOthers: number;
  netBalance: number;
  balancesWithFriends: Record<string, number>;
}

export const splitService = {
  getUsers: (): Promise<SplitUser[]> => apiClient.get<SplitUser[]>('/api/v1/split/users'),

  getGroups: (): Promise<SplitGroup[]> => apiClient.get<SplitGroup[]>('/api/v1/split/groups'),

  createGroup: (payload: { name: string; description?: string; memberIds?: string[] }): Promise<SplitGroup> =>
    apiClient.post<SplitGroup>('/api/v1/split/groups', payload),

  getExpenses: (): Promise<SplitExpense[]> => apiClient.get<SplitExpense[]>('/api/v1/split/expenses'),

  /** The caller's own position. */
  getBalances: (): Promise<SplitBalanceSummary> =>
    apiClient.get<SplitBalanceSummary>('/api/v1/split/balances'),

  /** The caller is always the payer. */
  createSplit: (payload: {
    name: string;
    totalAmount: number;
    memberUserIds: string[];
    referenceType?: string;
    referenceId?: string;
  }): Promise<SplitExpense> => apiClient.post<SplitExpense>('/api/v1/split/create', payload),

  /** Settles the caller's own share and credits the host. */
  settleShare: (
    payload: { expenseId: string; paymentMethod: 'WALLET' | 'CARD' },
    idempotencyKey: string
  ): Promise<unknown> =>
    apiClient.post<unknown>('/api/v1/split/settle', payload, { headers: idempotencyHeader(idempotencyKey) }),
};
