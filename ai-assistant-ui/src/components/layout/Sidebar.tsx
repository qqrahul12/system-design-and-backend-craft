'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Film,
  FileText,
  Bot,
  BarChart3,
  MessageSquare,
  Sparkles,
  Zap,
  UtensilsCrossed,
  Ticket,
  Activity,
  Sliders,
  Wallet,
  CreditCard,
  UserCheck,
  ChevronDown,
  CheckCircle2,
  X,
  Plus,
  Users,
  User,
  Key,
  LogIn,
  Shield,
  Layers,
} from 'lucide-react'
import { clsx } from 'clsx'
import {
  adminService,
  authService,
  concessionsService,
  getErrorMessage,
  notifyAuthChanged,
  openLiveStream,
  ORDER_EVENTS_PATH,
  Permissions,
  rbacPolicyEngine,
  SEAT_EVENTS_PATH,
  ticketService,
  walletService,
  type SeatEvent,
} from '@/services'
import { useAuth, useDemoPersonas } from '@/hooks/useAuth'
import { useCheckoutKey } from '@/hooks/useCheckoutKey'
import { Modal } from '@/components/ui/Modal'
import { formatCurrency } from '@/services/walletService'

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  description: string
  badge?: string
  requiresAuth?: boolean
  requiredPermissions?: string[]
}

interface NavSection {
  title: string
  requiresAuth?: boolean
  requiredPermissions?: string[]
  items: NavItem[]
}

const navSections: NavSection[] = [
  {
    title: 'Customer View',
    items: [
      {
        href: '/booking',
        label: 'Smart Movie Booking',
        icon: Film,
        description: 'Live seating & reservations',
        requiresAuth: false,
      },
      {
        href: '/concessions',
        label: 'Gourmet F&B Studio',
        icon: UtensilsCrossed,
        description: 'AI pairings & seat delivery',
        badge: 'NEW',
        requiresAuth: false,
      },
      {
        href: '/chat',
        label: 'AI Cinema Concierge',
        icon: MessageSquare,
        description: 'Dual Gemini 3.8 + Groq LPU',
        requiresAuth: false,
      },
      {
        href: '/tickets',
        label: 'Pass Wallet & Gate Scan',
        icon: Ticket,
        description: 'HMAC QR gate check-in',
        badge: 'VIP',
        requiresAuth: true,
        requiredPermissions: [Permissions.VIEW_TICKETS, Permissions.SCAN_GATE_PASS],
      },
      {
        href: '/wallet',
        label: 'CineCash Digital Wallet',
        icon: Wallet,
        description: 'Balance & transactions',
        badge: 'VIP',
        requiresAuth: true,
        requiredPermissions: [Permissions.BOOK_SEATS, Permissions.ORDER_FNB],
      },
      {
        href: '/split',
        label: 'SplitMoney Squads',
        icon: Users,
        description: 'Group bill splitting & settle',
        badge: 'NEW',
        requiresAuth: true,
        requiredPermissions: [Permissions.BOOK_SEATS, Permissions.ORDER_FNB],
      },
      {
        href: '/profile',
        label: 'Profile Hub',
        icon: User,
        description: 'Account & activity',
        requiresAuth: true,
      },
    ],
  },
  {
    title: 'Manager View',
    requiresAuth: true,
    requiredPermissions: [
      Permissions.MANAGE_THEATRE,
      Permissions.MANAGE_FNB_MENU,
      Permissions.MANAGE_RBAC,
      Permissions.DISPATCH_FNB_ORDER,
      Permissions.ADMIN_ACCESS,
    ],
    items: [
      {
        href: '/manager',
        label: 'Operations Control Hub',
        icon: Sliders,
        description: 'All-in-one cinema operations',
        badge: 'MGR',
        requiresAuth: true,
        requiredPermissions: [Permissions.MANAGE_THEATRE, Permissions.DISPATCH_FNB_ORDER, Permissions.ADMIN_ACCESS],
      },
      {
        href: '/manager?tab=auth',
        label: 'Auth Flow Manager',
        icon: Key,
        description: 'Current session & defenses',
        requiresAuth: true,
        requiredPermissions: [Permissions.MANAGE_RBAC, Permissions.ADMIN_ACCESS],
      },
      {
        href: '/manager?tab=rbac',
        label: 'RBAC Security Matrix',
        icon: Shield,
        description: 'Role-permission governance',
        requiresAuth: true,
        requiredPermissions: [Permissions.MANAGE_RBAC, Permissions.ADMIN_ACCESS],
      },
      {
        href: '/manager?tab=menu',
        label: 'F&B Menu Manager',
        icon: UtensilsCrossed,
        description: 'Dishes, stock & AI combos',
        requiresAuth: true,
        requiredPermissions: [Permissions.MANAGE_FNB_MENU, Permissions.ADMIN_ACCESS],
      },
      {
        href: '/manager?tab=theatre',
        label: 'Movie & Theatre Manager',
        icon: Film,
        description: 'Auditoriums, seats & surge',
        requiresAuth: true,
        requiredPermissions: [Permissions.MANAGE_THEATRE, Permissions.CATALOG_MUTATE, Permissions.ADMIN_ACCESS],
      },
    ],
  },
  {
    title: 'Admin View',
    requiresAuth: true,
    requiredPermissions: [
      Permissions.ADMIN_ACCESS,
      Permissions.VIEW_BOX_OFFICE,
      Permissions.AGENT_ORCHESTRATE,
      Permissions.APM_TRACES,
      Permissions.LLMOPS_TELEMETRY,
      Permissions.RAG_INGESTION,
    ],
    items: [
      {
        href: '/admin',
        label: 'Executive Studio & Intel',
        icon: BarChart3,
        description: 'Box office, yield & POs',
        badge: 'PRO',
        requiresAuth: true,
        requiredPermissions: [Permissions.ADMIN_ACCESS, Permissions.VIEW_BOX_OFFICE],
      },
      {
        href: '/agent',
        label: 'Autonomous Agent Swarm',
        icon: Bot,
        description: '7-Agent booking DAG & logs',
        requiresAuth: true,
        requiredPermissions: [Permissions.AGENT_ORCHESTRATE],
      },
      {
        href: '/tracing',
        label: 'APM Waterfall Traces',
        icon: Activity,
        description: 'OpenTelemetry spans & latency',
        badge: 'NEW',
        requiresAuth: true,
        requiredPermissions: [Permissions.APM_TRACES],
      },
      {
        href: '/analytics',
        label: 'LLMOps & Firewall',
        icon: Zap,
        description: 'Semantic cache & injection filter',
        requiresAuth: true,
        requiredPermissions: [Permissions.LLMOPS_TELEMETRY],
      },
      {
        href: '/documents',
        label: 'Script & Vector Knowledge',
        icon: FileText,
        description: 'Vector embeddings & RAG',
        requiresAuth: true,
        requiredPermissions: [Permissions.RAG_INGESTION],
      },
    ],
  },
]

export default function Sidebar() {
  const pathname = usePathname()
  const { user: currentUser } = useAuth()
  const { enabled: canSwitchPersona, personas } = useDemoPersonas()
  const [ticketCount, setTicketCount] = useState<number>(0)
  const [hasActiveOrder, setHasActiveOrder] = useState<boolean>(false)
  const [wallet, setWallet] = useState<{ balance: number; currency: string } | null>(null)
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false)
  const [topUpAmount, setTopUpAmount] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [circuitOccupancy, setCircuitOccupancy] = useState<number | null>(null)
  const topUpKey = useCheckoutKey(`sidebar:${currentUser?.email ?? ''}`)

  const isAuthenticated = Boolean(currentUser && pathname !== '/logout')
  const canPay = rbacPolicyEngine.hasAnyPermission(currentUser, [Permissions.BOOK_SEATS, Permissions.ORDER_FNB])
  const canSeeAnalytics = rbacPolicyEngine.hasPermission(currentUser, Permissions.VIEW_BOX_OFFICE)

  const loadTickets = useCallback(
    () =>
      ticketService
        .getTickets()
        .then((tickets) => setTicketCount(tickets.length))
        .catch(() => {}),
    []
  )
  const loadOrders = useCallback(
    () =>
      concessionsService
        .getOrders()
        .then((orders) => setHasActiveOrder(orders.some((o) => o.status === 'PREPARING' || o.status === 'READY')))
        .catch(() => {}),
    []
  )
  const loadWallet = useCallback(
    () =>
      walletService
        .getWalletSummary()
        .then((w) => setWallet({ balance: w.balance, currency: w.currency }))
        .catch(() => setWallet(null)),
    []
  )

  // Badges show the signed-in user's own data, so they only load and stream with a session
  useEffect(() => {
    if (!currentUser) {
      setTicketCount(0)
      setHasActiveOrder(false)
      setWallet(null)
      return
    }
    loadTickets()
    loadOrders()
    loadWallet()

    const seatSource = openLiveStream(SEAT_EVENTS_PATH)
    seatSource.addEventListener('seat-update', (e: MessageEvent) => {
      try {
        const payload = JSON.parse(e.data) as SeatEvent
        // The event may be about another patron, so read the own list again instead of counting
        if (payload.event === 'TICKET_ISSUED') {
          loadTickets()
          loadWallet()
        }
      } catch {
        // Ignore a malformed event
      }
    })
    seatSource.onresume = () => {
      loadTickets()
      loadWallet()
    }
    const orderSource = openLiveStream(ORDER_EVENTS_PATH)
    orderSource.onresume = loadOrders
    orderSource.addEventListener('order-update', loadOrders)

    return () => {
      seatSource.close()
      orderSource.close()
    }
  }, [currentUser, loadTickets, loadOrders, loadWallet])

  useEffect(() => {
    setCircuitOccupancy(null)
    if (!canSeeAnalytics) return
    adminService
      .getAnalytics()
      .then((a) => setCircuitOccupancy(a.kpis.circuitOccupancyRate ?? null))
      .catch(() => {})
  }, [canSeeAnalytics])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const handleRoleSwitch = async (roleName: string) => {
    try {
      const u = await authService.switchRole(roleName)
      setNotice(`Switched persona to ${u.fullName || u.name} (${u.roleDisplayName || u.role})`)
    } catch (err) {
      setNotice(getErrorMessage(err, 'Could not switch persona'))
    }
  }

  const handleWalletTopUp = async (amount: number) => {
    setTopUpAmount(amount)
    try {
      await walletService.topUp(amount, topUpKey.getKey(String(amount)))
      topUpKey.renew()
      setNotice(`Added ${formatCurrency(amount, wallet?.currency)} to CineMind Wallet!`)
      notifyAuthChanged()
    } catch (err) {
      setNotice(getErrorMessage(err, 'Top-up failed. You can safely try again.'))
    } finally {
      setTopUpAmount(null)
    }
  }

  const isItemVisible = (item: NavItem) => {
    if (!isAuthenticated) {
      return !item.requiresAuth
    }
    if (item.requiredPermissions && item.requiredPermissions.length > 0) {
      return rbacPolicyEngine.hasAnyPermission(currentUser, item.requiredPermissions)
    }
    return rbacPolicyEngine.canAccessRoute(currentUser, item.href)
  }

  const isSectionVisible = (section: NavSection) => {
    if (section.requiresAuth && !isAuthenticated) return false
    if (section.requiredPermissions && section.requiredPermissions.length > 0) {
      if (!rbacPolicyEngine.hasAnyPermission(currentUser, section.requiredPermissions)) {
        return false
      }
    }
    return section.items.some((item) => isItemVisible(item))
  }

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 flex w-64 flex-col"
      style={{
        backgroundColor: '#111111',
        borderRight: '1px solid #1f1f1f',
      }}
    >
      {/* Brand Logo */}
      <div
        className="flex items-center gap-3 px-6 py-5"
        style={{ borderBottom: '1px solid #1f1f1f' }}
      >
        <div
          className="flex h-9 w-9 items-center justify-center rounded-xl shadow-lg"
          style={{ backgroundColor: '#7c3aed', boxShadow: '0 0 16px #7c3aed66' }}
        >
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-base font-bold tracking-tight text-white">
              CineMind
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
              style={{ backgroundColor: '#7c3aed' }}
            >
              AI
            </span>
          </div>
          <p className="text-[10px] text-[#555] font-mono mt-0.5">Enterprise Platform</p>
        </div>
      </div>

      {/* User Persona & Fintech Wallet Pod */}
      <div className="px-3 py-2.5 border-b border-[#1f1f1f]">
        {isAuthenticated ? (
          <button
            onClick={() => setIsModalOpen(true)}
            className="w-full flex items-center justify-between p-2 rounded-xl bg-[#161616] hover:bg-[#202020] border border-[#242424] transition text-left group shadow-sm"
            title="Open account and wallet"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative">
                <img
                  src={
                    currentUser?.avatarUrl ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop'
                  }
                  alt="Avatar"
                  className="w-8 h-8 rounded-full object-cover border border-purple-500/40"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 border border-black" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {currentUser?.fullName}
                </p>
                <p className="text-[10px] text-purple-400 font-mono truncate">
                  {currentUser?.roleDisplayName || currentUser?.membershipTier || '👤 Member'}
                </p>
              </div>
            </div>
            {canPay && (
              <div className="text-right shrink-0">
                <span className="text-[11px] font-mono font-bold text-emerald-400 block">
                  {wallet ? formatCurrency(wallet.balance, wallet.currency) : '—'}
                </span>
                <span className="text-[9px] text-[#666] font-mono">Wallet</span>
              </div>
            )}
          </button>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-[#161616] p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-400">
                <User className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white">Guest Visitor</p>
                <p className="text-[10px] text-zinc-500">Browsing Mode</p>
              </div>
            </div>
            <Link
              href="/login"
              className="flex items-center justify-center gap-1.5 w-full py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs shadow-md shadow-purple-600/20 transition"
            >
              <Key className="h-3.5 w-3.5" />
              <span>Sign In / Access</span>
            </Link>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        {navSections.filter(isSectionVisible).map((section) => {
          const visibleItems = section.items.filter(isItemVisible)
          if (visibleItems.length === 0) return null

          return (
            <div key={section.title}>
              <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-wider text-[#666]">
                {section.title}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                const Icon = item.icon
                const isActive =
                  pathname === item.href || pathname.startsWith(item.href + '/')

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={clsx(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs transition-all duration-150',
                        isActive
                          ? 'text-white'
                          : 'text-[#888] hover:bg-[#181818] hover:text-white',
                      )}
                      style={
                        isActive
                          ? {
                              backgroundColor: '#7c3aed20',
                              border: '1px solid #7c3aed55',
                            }
                          : undefined
                      }
                    >
                      <div
                        className={clsx(
                          'flex h-7 w-7 items-center justify-center rounded-lg transition-colors',
                          isActive
                            ? 'bg-[#7c3aed] text-white shadow'
                            : 'bg-[#1a1a1a] text-[#666] group-hover:text-white',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={clsx(
                              'truncate font-semibold',
                              isActive ? 'text-white' : '',
                            )}
                          >
                            {item.label}
                          </p>
                          {item.href === '/tickets' && ticketCount > 0 ? (
                            <span className="rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 text-[9px] font-mono font-bold">
                              {ticketCount} PASS{ticketCount > 1 ? 'ES' : ''}
                            </span>
                          ) : item.href === '/concessions' && hasActiveOrder ? (
                            <span className="rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 px-1.5 py-0.2 text-[9px] font-mono font-bold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" /> KITCHEN
                            </span>
                          ) : item.badge ? (
                            <span className="rounded bg-gradient-to-r from-purple-500 to-indigo-500 px-1.5 py-0.2 text-[9px] font-bold text-white shadow-sm">
                              {item.badge}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-[10px] text-[#555] group-hover:text-[#777]">
                          {item.description}
                        </p>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )})}
      </nav>

      {/* Footer Info */}
      <div className="p-4 border-t border-[#1f1f1f] space-y-2">
        <div className="flex items-center gap-2.5 rounded-xl bg-[#0a0a0a] p-3 border border-[#1a1a1a]">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#7c3aed22]">
            <Zap className="h-3.5 w-3.5 text-[#a78bfa]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-semibold text-gray-200 truncate">Circuit Mesh Active</p>
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <p className="text-[10px] text-[#666] truncate font-mono">
              {circuitOccupancy !== null ? `${circuitOccupancy.toFixed(1)}% Occupancy • SSE` : 'Circuit Live • SSE'}
            </p>
          </div>
        </div>
      </div>
      {/* Toast Notification */}
      {notice && (
        <div className="fixed bottom-6 left-6 z-50 flex items-center gap-2 rounded-xl border border-purple-500/40 bg-purple-950/95 px-4 py-2.5 text-xs text-purple-200 shadow-2xl backdrop-blur-md animate-slide-up">
          <CheckCircle2 className="h-4 w-4 text-purple-400" />
          <span role="status">{notice}</span>
        </div>
      )}

      {/* Role Switcher & Fintech Wallet Modal */}
      {isModalOpen && (
        <Modal
          label="Account and wallet"
          onClose={() => setIsModalOpen(false)}
          className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-6 shadow-2xl"
        >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Account & Wallet Hub</h3>
                  <p className="text-xs text-zinc-400">Reload stored-value CineCash</p>
                </div>
              </div>
              <button
                aria-label="Close"
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Fintech Digital Wallet Card */}
            {canPay && <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/30 via-zinc-900 to-zinc-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-bold text-white">CineMind Fintech Digital Wallet</span>
                </div>
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                  Active Stored Value
                </span>
              </div>

              <div className="flex items-baseline justify-between pt-1">
                <div>
                  <span className="text-2xl font-mono font-extrabold text-white">
                    {wallet ? formatCurrency(wallet.balance, wallet.currency) : '—'}
                  </span>
                  <span className="text-xs text-zinc-400 ml-1.5 font-mono">{wallet?.currency}</span>
                </div>
                <span className="text-xs text-zinc-400 font-mono">1-Click Booking Ready</span>
              </div>

              {/* Instant Top-Up Options */}
              <div className="flex items-center gap-2 pt-1 border-t border-zinc-800/80">
                <span className="text-[11px] text-zinc-400 font-semibold">Quick Reload:</span>
                {[25, 50, 100].map((amt) => (
                  <button
                    key={amt}
                    onClick={() => handleWalletTopUp(amt)}
                    disabled={topUpAmount !== null}
                    className="flex-1 py-1 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-mono font-bold transition disabled:opacity-50"
                  >
                    +{formatCurrency(amt, wallet?.currency)}
                  </button>
                ))}
              </div>
            </div>}

            {/* Role Persona Switcher (demo mode only) */}
            {canSwitchPersona && <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Select Active Authenticated Persona
                </h4>
                <span className="text-[10px] text-purple-400 font-mono">Instant RBAC Switch</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {personas.map((p) => {
                  const isCurrent = (currentUser?.userId && p.userId && currentUser.userId === p.userId) || (currentUser?.email && p.email && currentUser.email.toLowerCase() === p.email.toLowerCase()) || currentUser?.role === p.role
                  const displayName = p.fullName || p.name || p.roleDisplayName || p.role
                  const badgeText = p.roleDisplayName || p.role
                  const descText = p.membershipTier || p.roleDisplayName || p.role
                  return (
                    <button
                      key={p.role}
                      onClick={() => handleRoleSwitch(p.role)}
                      className={`p-3 rounded-xl border text-left transition ${
                        isCurrent
                          ? 'bg-purple-950/40 border-purple-500 shadow-md shadow-purple-500/10'
                          : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{displayName}</span>
                        <span className="text-[10px] font-mono text-purple-300 font-semibold">{badgeText}</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">{descText}</p>
                    </button>
                  )
                })}
              </div>
            </div>}
        </Modal>
      )}
    </aside>
  )
}
