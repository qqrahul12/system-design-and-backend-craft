export const TOP_UP_PRESETS = [25, 50, 100, 200, 500] as const

export interface FundingMethodConfig {
  id: 'STRIPE_CARD' | 'APPLE_PAY' | 'ACH'
  label: string
  iconName: string
  fee: string
  processingTime: string
}

export const FUNDING_METHODS: FundingMethodConfig[] = [
  {
    id: 'STRIPE_CARD',
    label: 'Stripe Card',
    iconName: 'CreditCard',
    fee: 'Zero Fee',
    processingTime: 'Instant',
  },
  {
    id: 'APPLE_PAY',
    label: 'Apple Pay',
    iconName: 'Zap',
    fee: 'Zero Fee',
    processingTime: 'Instant',
  },
  {
    id: 'ACH',
    label: 'Direct ACH',
    iconName: 'ShieldCheck',
    fee: 'Zero Fee',
    processingTime: 'Instant',
  },
]

export const TRANSACTION_FILTERS = [
  { id: 'ALL', label: 'All Transactions' },
  { id: 'TOP_UP', label: 'Top-Ups & Grants' },
  { id: 'TICKET', label: 'Ticket Bookings' },
  { id: 'CONCESSIONS', label: 'F&B Concessions' },
  { id: 'SPLIT', label: 'Split Settlements' },
] as const

export interface TxnBadgeConfig {
  label: string
  color: string
  isCredit: boolean
}

export const TRANSACTION_TYPE_CONFIGS: Record<string, TxnBadgeConfig> = {
  TOP_UP: { label: 'CineCash Top-Up', color: 'emerald', isCredit: true },
  WALLET_TOPUP: { label: 'Stored Value Top-Up', color: 'emerald', isCredit: true },
  SIGNUP_BONUS: { label: 'Welcome Bonus', color: 'purple', isCredit: true },
  TICKET_PURCHASE: { label: 'Box Office Booking', color: 'indigo', isCredit: false },
  CONCESSIONS_ORDER: { label: 'Gourmet F&B', color: 'amber', isCredit: false },
  SPLIT_SETTLE: { label: 'Squad Bill Share', color: 'sky', isCredit: false },
  REFUND: { label: 'Cancellation Refund', color: 'emerald', isCredit: true },
}
