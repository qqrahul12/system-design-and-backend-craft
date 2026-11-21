export interface DashboardTabConfig {
  id: string
  label: string
  iconName: string
  badge?: string
  description: string
}

export const ADMIN_TABS: DashboardTabConfig[] = [
  {
    id: 'overview',
    label: 'Overview & KPIs',
    iconName: 'LayoutDashboard',
    description: 'Executive Box Office revenues, occupancy, attach rates & AI briefing',
  },
  {
    id: 'catalog',
    label: 'Studio & Catalog Management',
    iconName: 'Film',
    badge: 'CRUD',
    description: 'Theatrical releases, pricing tiers, auditorium screen allocations & posters',
  },
  {
    id: 'trends',
    label: 'Critic & Market Intelligence',
    iconName: 'TrendingUp',
    badge: 'MCP',
    description: 'Real-time Rotten Tomatoes critic scores, Metacritic consensus & cinema insights',
  },
  {
    id: 'predictions',
    label: 'Predictive AI Engine',
    iconName: 'Sparkles',
    badge: 'AI',
    description: 'Occupancy forecasting, dynamic price sensitivity & automated scheduling',
  },
]

export const MANAGER_TABS: DashboardTabConfig[] = [
  {
    id: 'auth',
    label: 'Active Sessions & Security',
    iconName: 'Key',
    description: 'Real-time Redis JWT sessions, active devices, and token revocation',
  },
  {
    id: 'rbac',
    label: 'PBAC Permission Matrix',
    iconName: 'Shield',
    description: 'Role-to-permission mapping, operational clearance and user persona profiles',
  },
  {
    id: 'menu',
    label: 'F&B Studio & Stock Manager',
    iconName: 'UtensilsCrossed',
    description: 'Live dish stock toggling, culinary pricing, and AI combo management',
  },
  {
    id: 'theatre',
    label: 'Screen & Floor Operations',
    iconName: 'Film',
    description: 'Auditorium status, emergency screen locks, and occupancy monitoring',
  },
]

export interface KpiMetricConfig {
  key: string
  label: string
  formatter: 'currency' | 'percent' | 'number'
  iconName: string
  color: string
}

export const ADMIN_KPI_CONFIGS: KpiMetricConfig[] = [
  { key: 'totalGrossRevenue', label: 'Circuit Gross Box Office', formatter: 'currency', iconName: 'DollarSign', color: 'emerald' },
  { key: 'circuitOccupancyRate', label: 'Circuit Seat Occupancy', formatter: 'percent', iconName: 'Users', color: 'purple' },
  { key: 'totalTicketsSold', label: 'Total Admissions', formatter: 'number', iconName: 'Ticket', color: 'sky' },
  { key: 'concessionsRevenue', label: 'F&B Concessions Gross', formatter: 'currency', iconName: 'UtensilsCrossed', color: 'amber' },
  { key: 'fnbAttachRate', label: 'F&B Attach Ratio', formatter: 'percent', iconName: 'Activity', color: 'indigo' },
]
