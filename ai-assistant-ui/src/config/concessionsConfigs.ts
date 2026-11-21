export interface FnbCategoryConfig {
  id: string
  label: string
  icon: string
  description: string
}

export const FNB_CATEGORIES: FnbCategoryConfig[] = [
  { id: 'ALL', label: 'All Items', icon: '🍽️', description: 'Complete gourmet theatrical menu' },
  { id: 'Combos', label: 'Combos & Bundles', icon: '✨', description: 'Curated value pairings and beverage sets' },
  { id: 'Popcorn', label: 'Artisanal Popcorn', icon: '🍿', description: 'Truffle butter, caramel, cheddar & warm kettle corn' },
  { id: 'Beverages', label: 'Craft Beverages', icon: '🥤', description: 'Nitro cold brews, craft sodas & signature mocktails' },
  { id: 'Hot Food', label: 'Gourmet Hot Food', icon: '🍔', description: 'Angus sliders, flatbreads & loaded nacho platters' },
  { id: 'Candy', label: 'Theater Confections', icon: '🍬', description: 'Premium chocolates, gummies & imported confections' },
]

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

export interface PosDiscountPreset {
  id: 'NONE' | 'STAFF_20' | 'VIP_COMP'
  label: string
  rate: number
  description: string
}

export const POS_DISCOUNT_PRESETS: PosDiscountPreset[] = [
  { id: 'NONE', label: 'Standard Rate (0%)', rate: 0, description: 'Default retail menu price' },
  { id: 'STAFF_20', label: 'Staff Discount (-20%)', rate: 0.2, description: 'Cinema associate meal discount' },
  { id: 'VIP_COMP', label: 'Executive VIP Comp (100%)', rate: 1.0, description: 'Lounge manager guest courtesy order' },
]

export const QUICK_CASH_TENDERS = [10, 20, 50, 100] as const
