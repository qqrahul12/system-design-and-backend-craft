export const TOP_UP_PRESETS = [25, 50, 100, 200, 500] as const

export const TRANSACTION_FILTERS = [
  { id: 'ALL', label: 'All Transactions' },
  { id: 'TOP_UP', label: 'Top-Ups & Grants' },
  { id: 'TICKET', label: 'Ticket Bookings' },
  { id: 'CONCESSIONS', label: 'F&B Concessions' },
  { id: 'SPLIT', label: 'Split Settlements' },
] as const
