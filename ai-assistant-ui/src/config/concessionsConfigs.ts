export const DIETARY_OPTIONS = [
  'ALL',
  'Gluten-Free',
  'Vegan',
  'Vegetarian',
  'Halal',
  'Organic',
] as const

export interface OrderStatusConfig {
  id: string
  label: string
  color: string
  badgeBg: string
  badgeBorder: string
  badgeText: string
  description: string
  nextPossibleStatuses: string[]
}

export const ORDER_STATUS_FLOW: Record<string, OrderStatusConfig> = {
  PLACED: {
    id: 'PLACED',
    label: 'Order Placed',
    color: 'amber',
    badgeBg: 'bg-amber-500/10',
    badgeBorder: 'border-amber-500/30',
    badgeText: 'text-amber-400',
    description: 'Order confirmed and queued in kitchen display system (KDS)',
    nextPossibleStatuses: ['PREPARING', 'CANCELLED'],
  },
  PREPARING: {
    id: 'PREPARING',
    label: 'In Kitchen Prep',
    color: 'sky',
    badgeBg: 'bg-sky-500/10',
    badgeBorder: 'border-sky-500/30',
    badgeText: 'text-sky-400',
    description: 'Culinary chef actively assembling gourmet order',
    nextPossibleStatuses: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  },
  READY_FOR_PICKUP: {
    id: 'READY_FOR_PICKUP',
    label: 'Ready at Counter',
    color: 'purple',
    badgeBg: 'bg-purple-500/10',
    badgeBorder: 'border-purple-500/30',
    badgeText: 'text-purple-400',
    description: 'Order bagged and waiting at the express concessions pick-up station',
    nextPossibleStatuses: ['DELIVERED'],
  },
  OUT_FOR_DELIVERY: {
    id: 'OUT_FOR_DELIVERY',
    label: 'Runner En Route',
    color: 'indigo',
    badgeBg: 'bg-indigo-500/10',
    badgeBorder: 'border-indigo-500/30',
    badgeText: 'text-indigo-400',
    description: 'Floor usher runner dispatching tray to patron auditorium seat',
    nextPossibleStatuses: ['DELIVERED'],
  },
  DELIVERED: {
    id: 'DELIVERED',
    label: 'Delivered',
    color: 'emerald',
    badgeBg: 'bg-emerald-500/10',
    badgeBorder: 'border-emerald-500/30',
    badgeText: 'text-emerald-400',
    description: 'Order hand-delivered to seat or picked up at counter',
    nextPossibleStatuses: [],
  },
  CANCELLED: {
    id: 'CANCELLED',
    label: 'Cancelled',
    color: 'rose',
    badgeBg: 'bg-rose-500/10',
    badgeBorder: 'border-rose-500/30',
    badgeText: 'text-rose-400',
    description: 'Order cancelled and funds returned to CineCash wallet',
    nextPossibleStatuses: [],
  },
}

export const QUICK_CASH_TENDERS = [10, 20, 50, 100] as const
