'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Shield,
  Key,
  UtensilsCrossed,
  Film,
  Users,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Plus,
  Sliders,
  DollarSign,
  Lock,
  Unlock,
  Eye,
  Activity,
  Zap,
  Clock,
  Sparkles,
  Ticket,
  ChevronRight,
  UserCheck,
  Smartphone,
  Globe,
  Flame,
  X,
} from 'lucide-react'
import {
  authService,
  concessionsService,
  getErrorMessage,
  movieService,
  Permissions,
  rbacPolicyEngine,
  ticketService,
  type Seat,
  type SeatTier,
  type Auditorium,
  type ConcessionItem,
  type Movie,
} from '@/services'
import { useAuth, useDemoPersonas } from '@/hooks/useAuth'
import { Modal } from '@/components/ui/Modal'
import { AlertBanner, Toast, type ToastMessage } from '@/components/ui/AlertToast'
import { RbacAccessShield } from '@/components/ui/RbacAccessShield'

function ManagerPortalContent() {
  const searchParams = useSearchParams()
  const initialTab = searchParams.get('tab') || 'auth'

  const [activeTab, setActiveTab] = useState<'auth' | 'rbac' | 'menu' | 'theatre'>(
    initialTab === 'rbac' || initialTab === 'menu' || initialTab === 'theatre' ? initialTab : 'auth'
  )

  const { user: currentUser, isLoading: isLoadingAuth } = useAuth()
  const { enabled: canSwitchPersona } = useDemoPersonas()
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)

  // RBAC Manager State
  const rbacRoles = [
    { id: 'EXECUTIVE_ADMIN', name: 'Executive Operations Director', badge: '🛡️ Circuit HQ' },
    { id: 'CINEMA_MANAGER', name: 'Cinema Operations Manager', badge: '📋 General Manager' },
    { id: 'AUDITORIUM_USHER', name: 'Auditorium Floor Usher', badge: '🎟️ Turnstile Staff' },
    { id: 'VIP_PATRON', name: 'Gold VIP Patron', badge: '👑 Gold Member' },
    { id: 'STANDARD_GUEST', name: 'Standard Registered Patron', badge: '👤 Member' },
    { id: 'ANONYMOUS', name: 'Guest Visitor', badge: '🌐 Public Web' },
  ]

  const rbacPermissions = [
    { code: 'VIEW_MOVIES', label: 'Browse Movie Catalog', category: 'Theatrical' },
    { code: 'BOOK_SEATS', label: 'Reserve & Lock Seats', category: 'Theatrical' },
    { code: 'VIP_RECLINER_ACCESS', label: 'VIP Heated Recliner Access', category: 'Theatrical' },
    { code: 'SCAN_GATE_PASS', label: 'Optical Gate Turnstile Validation', category: 'Theatrical' },
    { code: 'MANAGE_THEATRE', label: 'Auditorium & Seating Layout Ops', category: 'Theatrical' },
    { code: 'DYNAMIC_YIELD_SURGE', label: 'Yield Multiplier & Surge Config', category: 'Theatrical' },
    { code: 'ORDER_FNB', label: 'Order Gourmet Concessions', category: 'Concessions' },
    { code: 'DISPATCH_FNB_ORDER', label: 'Kitchen Dispatch & Status Update', category: 'Concessions' },
    { code: 'MANAGE_FNB_MENU', label: 'Create/Edit F&B Menu & Combos', category: 'Concessions' },
    { code: 'VIEW_BOX_OFFICE', label: 'Circuit Gross Box Office Analytics', category: 'Intelligence' },
    { code: 'CATALOG_MUTATE', label: 'Modify Theatrical Release Slate', category: 'Intelligence' },
    { code: 'APM_TRACES', label: 'OpenTelemetry Distributed APM', category: 'Infrastructure' },
    { code: 'LLMOPS_TELEMETRY', label: 'Prompt Injection Defense Metrics', category: 'Infrastructure' },
    { code: 'AGENT_ORCHESTRATE', label: 'Autonomous Swarm Orchestration', category: 'Infrastructure' },
    { code: 'MANAGE_RBAC', label: 'Role-Permission Governance & Tokens', category: 'Infrastructure' },
  ]

  const rolePermissionMap: Record<string, string[]> = {
    EXECUTIVE_ADMIN: rbacPermissions.map((p) => p.code),
    CINEMA_MANAGER: [
      'VIEW_MOVIES', 'BOOK_SEATS', 'VIP_RECLINER_ACCESS', 'SCAN_GATE_PASS',
      'MANAGE_THEATRE', 'DYNAMIC_YIELD_SURGE', 'ORDER_FNB', 'DISPATCH_FNB_ORDER',
      'MANAGE_FNB_MENU', 'VIEW_BOX_OFFICE', 'CATALOG_MUTATE', 'MANAGE_RBAC'
    ],
    AUDITORIUM_USHER: ['VIEW_MOVIES', 'SCAN_GATE_PASS', 'DISPATCH_FNB_ORDER'],
    VIP_PATRON: ['VIEW_MOVIES', 'BOOK_SEATS', 'VIP_RECLINER_ACCESS', 'ORDER_FNB', 'AGENT_ORCHESTRATE'],
    STANDARD_GUEST: ['VIEW_MOVIES', 'BOOK_SEATS', 'ORDER_FNB'],
    ANONYMOUS: ['VIEW_MOVIES'],
  }

  // F&B Menu Manager State
  const [menuItems, setMenuItems] = useState<ConcessionItem[]>([])
  const [isAddDishOpen, setIsAddDishOpen] = useState(false)
  const [newDish, setNewDish] = useState({
    name: '',
    category: 'POPCORN',
    price: 14.5,
    calories: 450,
    dietary: 'Gluten-Free',
    description: '',
  })

  // Theatre & Seating State
  const [movies, setMovies] = useState<Movie[]>([])
  const [circuitAuditoriums, setCircuitAuditoriums] = useState<Auditorium[]>([])
  const [selectedAuditorium, setSelectedAuditorium] = useState<string>('')
  const [isReleasingLocks, setIsReleasingLocks] = useState(false)

  // Screen Reallocation State
  const [seatPlan, setSeatPlan] = useState<{ seats: Seat[]; tiers: SeatTier[] } | null>(null)
  const [reallocatingMovie, setReallocatingMovie] = useState<Movie | null>(null)
  const [targetAuditorium, setTargetAuditorium] = useState<string>('')
  const [isReallocating, setIsReallocating] = useState<boolean>(false)

  // Dynamic Auditoriums derived directly from database movies & auditoriums table (SSOT)
  const availableAuditoriums = circuitAuditoriums.length > 0
    ? circuitAuditoriums.map((a) => a.name)
    : Array.from(new Set(movies.map((m) => m.auditorium).filter(Boolean) as string[]))

  const effectiveAuditorium = selectedAuditorium || availableAuditoriums[0] || (circuitAuditoriums[0]?.name ?? '')

  const handleConfirmReallocation = async () => {
    if (!reallocatingMovie || !targetAuditorium || isReallocating) return
    setIsReallocating(true)
    try {
      const updated = await movieService.updateMovie(reallocatingMovie.id, {
        ...reallocatingMovie,
        auditorium: targetAuditorium,
      })
      setMovies((prev) =>
        prev.map((m) => (m.id === reallocatingMovie.id ? { ...m, auditorium: updated.auditorium || targetAuditorium } : m))
      )
      showToast(`'${reallocatingMovie.title}' reallocated to ${targetAuditorium}`, 'success', 'Screen Reallocation Complete')
      setReallocatingMovie(null)
    } catch (e) {
      showToast(getErrorMessage(e, 'The auditorium could not be updated'), 'error', 'Reallocation Failed')
    } finally {
      setIsReallocating(false)
    }
  }

  const showToast = (
    msg: string,
    type: 'success' | 'error' | 'warning' | 'info' = 'success',
    title?: string
  ) => {
    setToast({
      type,
      title: title || (type === 'success' ? 'Manager Action Complete' : type === 'error' ? 'Action Failed' : type === 'warning' ? 'Alert' : 'Notice'),
      message: msg,
    })
  }

  const isAuthorized = Boolean(
    currentUser &&
    currentUser.isAuthenticated &&
    rbacPolicyEngine.hasAnyPermission(currentUser, [
      Permissions.MANAGE_THEATRE,
      Permissions.MANAGE_FNB_MENU,
      Permissions.MANAGE_RBAC,
      Permissions.DISPATCH_FNB_ORDER,
      Permissions.ADMIN_ACCESS,
    ])
  )

  const auditoriumId = circuitAuditoriums.find((a) => a.name === effectiveAuditorium)?.id
  useEffect(() => {
    setSeatPlan(null)
    if (!auditoriumId) return
    let isCurrent = true
    ticketService.getSeatPlan(auditoriumId).then(
      (plan) => isCurrent && setSeatPlan(plan),
      (err: unknown) => isCurrent && setLoadError(getErrorMessage(err, 'The seats could not be loaded'))
    )
    return () => {
      isCurrent = false
    }
  }, [auditoriumId])

  const loadData = useCallback(async () => {
    setIsLoading(true)
    const [menu, movieList, audList] = await Promise.allSettled([
      concessionsService.getMenu(),
      movieService.getMovies(),
      movieService.getAuditoriums(),
    ])
    // A failed part keeps its last known data
    if (menu.status === 'fulfilled') setMenuItems(menu.value)
    if (movieList.status === 'fulfilled') setMovies(movieList.value)
    if (audList.status === 'fulfilled') setCircuitAuditoriums(audList.value)
    const failed = [menu, movieList, audList].find((r) => r.status === 'rejected')
    setLoadError(failed ? getErrorMessage((failed as PromiseRejectedResult).reason, 'Some data could not be loaded') : null)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (isAuthorized) loadData()
  }, [isAuthorized, loadData])

  const handleElevateRole = async (targetRole: string) => {
    try {
      const u = await authService.switchRole(targetRole)
      showToast(`Switched persona to ${u.fullName || u.name} (${u.roleDisplayName || u.role})`)
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not switch persona'), 'error')
    }
  }

  const handleToggleDishStock = async (dishId: string) => {
    const current = menuItems.find((i) => i.id === dishId)
    const nextStock = current ? current.inStock === false : false
    try {
      const updated = await concessionsService.toggleStock(dishId, nextStock)
      setMenuItems((prev) =>
        prev.map((item) =>
          item.id === dishId
            ? { ...item, inStock: updated?.inStock ?? nextStock }
            : item
        )
      )
      showToast(`Kitchen inventory status saved: ${(updated?.inStock ?? nextStock) ? 'In Stock' : 'Sold Out'}`)
    } catch (err) {
      showToast(getErrorMessage(err, 'The stock status could not be updated'), 'error')
    }
  }

  const handleCreateDish = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDish.name.trim()) return
    const dishPayload = {
      name: newDish.name,
      category: newDish.category,
      price: Number(newDish.price),
      calories: Number(newDish.calories),
      dietary: [newDish.dietary],
      genrePairings: ['Action', 'Sci-Fi'],
      description: newDish.description || 'Artisanal kitchen offering created by Cinema General Manager',
      inStock: true,
      icon: newDish.category === 'BEVERAGES' ? '🥤' : newDish.category === 'HOT_FOOD' ? '🍔' : newDish.category === 'SWEETS' ? '🍨' : '🍿',
    }
    try {
      const created = await concessionsService.saveItem(dishPayload)
      setMenuItems((prev) => [created, ...prev])
      setIsAddDishOpen(false)
      setNewDish({ name: '', category: 'POPCORN', price: 14.5, calories: 450, dietary: 'Gluten-Free', description: '' })
      showToast(`Added '${created.name}' to live Concessions menu`)
    } catch (err) {
      showToast(getErrorMessage(err, 'The dish could not be saved'), 'error')
    }
  }

  const handleForceReleaseLocks = async () => {
    setIsReleasingLocks(true)
    try {
      const { released } = await ticketService.releaseAllLocks()
      showToast(`Released ${released} seat hold${released === 1 ? '' : 's'}`)
    } catch (err) {
      showToast(getErrorMessage(err, 'Seat holds could not be released'), 'error')
    } finally {
      setIsReleasingLocks(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 animate-fade-in pb-20 text-white">
      {/* Toast Notification */}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-800 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 shadow-lg shadow-purple-600/30 text-white">
              <Sliders className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight text-white">
                  Cinema Operations & Manager Portal
                </h1>
                <span className="rounded-full bg-purple-500/20 border border-purple-500/40 px-2.5 py-0.5 text-[10px] font-mono font-bold text-purple-300 uppercase">
                  Manager View
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Auth Flows, RBAC Matrices, Gourmet Menu Curation, and Auditorium Seating Architecture
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {currentUser && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono">
              <span className="text-zinc-500">Active Persona:</span>
              <span className="text-purple-300 font-bold">{currentUser.fullName}</span>
              <span className="px-1.5 py-0.2 rounded bg-purple-950/80 border border-purple-500/40 text-[10px] text-purple-200">
                {currentUser.role}
              </span>
            </div>
          )}
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition active:scale-95"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-zinc-400 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh State
          </button>
        </div>
      </div>

      {/* RBAC Access Shield for Non-Managers */}
      {!isAuthorized && !isLoadingAuth && (
        <RbacAccessShield
          title="Cinema Manager Operations Clearance Required"
          requiredPermissions={[
            Permissions.MANAGE_THEATRE,
            Permissions.MANAGE_FNB_MENU,
            Permissions.MANAGE_RBAC,
            Permissions.DISPATCH_FNB_ORDER,
            Permissions.ADMIN_ACCESS,
          ]}
          currentUser={currentUser}
          description="The Manager Operations Portal requires operational permissions (MANAGE_THEATRE, MANAGE_FNB_MENU, or MANAGE_RBAC) to manage Auth sessions, RBAC matrices, and menus."
        />
      )}

      {loadError && isAuthorized && (
        <AlertBanner type="error" title="Operations data" message={loadError} />
      )}

      {/* Authorized Manager View */}
      {isAuthorized && (
        <>
          {/* Navigation Tabs Bar */}
          <div className="flex border-b border-zinc-800 space-x-2">
            {([
              { id: 'auth', label: 'Auth Flow Manager', icon: Key, badge: `Session` },
              { id: 'rbac', label: 'RBAC Security Matrix', icon: Shield, badge: '6 Personas' },
              { id: 'menu', label: 'F&B Menu Manager', icon: UtensilsCrossed, badge: `${menuItems.length} Dishes` },
              { id: 'theatre', label: 'Movie & Theatre / Seats', icon: Film, badge: `${movies.length} Titles` },
            ] as const).map((tab) => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 font-semibold text-xs border-b-2 transition ${
                    isActive
                      ? 'border-purple-500 text-white bg-purple-950/20'
                      : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-purple-400' : 'text-zinc-500'}`} />
                  <span>{tab.label}</span>
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                      isActive ? 'bg-purple-500/30 text-purple-200' : 'bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              )
            })}
          </div>

          {/* TAB 1: AUTH FLOW MANAGER */}
          {activeTab === 'auth' && (
            <div className="space-y-6">
              {/* Current session. The backend has no session listing or remote revocation. */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden shadow-xl">
                <div className="p-4 border-b border-zinc-800 flex items-center gap-2 bg-zinc-900/80">
                  <Key className="h-4 w-4 text-purple-400" />
                  <h3 className="text-sm font-bold text-white">Your Session</h3>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 text-xs">
                  <div>
                    <dt className="text-zinc-500">Signed in as</dt>
                    <dd className="font-semibold text-white mt-0.5">{currentUser?.fullName}</dd>
                    <dd className="font-mono text-zinc-400">{currentUser?.email}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Role</dt>
                    <dd className="font-mono text-purple-300 mt-0.5">{currentUser?.role}</dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Permissions</dt>
                    <dd className="font-mono text-zinc-300 mt-0.5 break-words">
                      {currentUser?.permissions?.join(', ') || 'None'}
                    </dd>
                  </div>
                </dl>
                <div className="px-4 pb-4">
                  <Link
                    href="/logout"
                    className="inline-flex items-center gap-2 py-1.5 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-500/40 text-xs font-bold transition"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>End This Session</span>
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: RBAC SECURITY MATRIX */}
          {activeTab === 'rbac' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Shield className="h-4 w-4 text-purple-400" />
                      Role-Based Access Control (RBAC) Governance Matrix
                    </h3>
                    <p className="text-xs text-zinc-400">
                      Cross-reference roles with security policies enforced across backend controllers & frontend routes
                    </p>
                  </div>
                  {canSwitchPersona && <div className="flex gap-2">
                    {rbacRoles.slice(0, 3).map((r) => (
                      <button
                        key={r.id}
                        onClick={() => handleElevateRole(r.id)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-purple-900/40 border border-zinc-700 hover:border-purple-500/40 text-[10px] font-mono text-zinc-200 transition"
                      >
                        Emulate {r.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>}
                </div>

                <div className="overflow-x-auto rounded-xl border border-zinc-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 text-zinc-400 font-mono uppercase text-[10px] border-b border-zinc-800">
                      <tr>
                        <th className="py-3 px-4">Operation / Permission</th>
                        <th className="py-3 px-4">Domain</th>
                        {rbacRoles.map((r) => (
                          <th key={r.id} className="py-3 px-3 text-center">
                            <span className="block font-bold text-zinc-200">{r.id.replace('_', ' ')}</span>
                            <span className="text-[9px] text-purple-400 font-normal">{r.badge}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 bg-zinc-900/30">
                      {rbacPermissions.map((perm) => (
                        <tr key={perm.code} className="hover:bg-zinc-800/30 transition">
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-white">{perm.label}</div>
                            <div className="font-mono text-[10px] text-zinc-500">{perm.code}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[10px]">
                            <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
                              {perm.category}
                            </span>
                          </td>
                          {rbacRoles.map((r) => {
                            const isAllowed = rolePermissionMap[r.id]?.includes(perm.code)
                            return (
                              <td key={r.id} className="py-2.5 px-3 text-center">
                                {isAllowed ? (
                                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                    ✓
                                  </span>
                                ) : (
                                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800/60 text-zinc-600">
                                    ✕
                                  </span>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: F&B MENU MANAGER */}
          {activeTab === 'menu' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <UtensilsCrossed className="h-5 w-5 text-amber-400" />
                    Gourmet Concessions & Sensory Studio Catalog
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Live menu items, pricing, inventory availability toggles, and AI sensory pairing combos
                  </p>
                </div>
                <button
                  onClick={() => setIsAddDishOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs shadow-lg shadow-amber-500/20 transition active:scale-95 self-start sm:self-auto"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Specialty Offering</span>
                </button>
              </div>

              {/* Menu Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {menuItems.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3 relative group hover:border-zinc-700 transition"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">{item.icon || '🍿'}</span>
                        <div>
                          <h4 className="text-sm font-bold text-white">{item.name}</h4>
                          <span className="text-[10px] font-mono text-zinc-400 uppercase">{item.category}</span>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-amber-400">
                        ${Number(item.price).toFixed(2)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400 line-clamp-2">{item.description}</p>

                    <div className="flex flex-wrap gap-1">
                      {(item.dietary || []).map((tag: string) => (
                        <span key={tag} className="px-1.5 py-0.2 rounded bg-zinc-800 text-[9px] font-mono text-zinc-300">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-zinc-800 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.inStock !== false ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        <span className="text-[11px] font-semibold text-zinc-300">
                          {item.inStock !== false ? 'In Stock (Live)' : 'Sold Out'}
                        </span>
                      </div>
                      <button
                        onClick={() => handleToggleDishStock(item.id)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-semibold border border-zinc-700 transition"
                      >
                        Toggle Stock
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Dish Modal */}
              {isAddDishOpen && (
                <Modal label="Add concession item" onClose={() => setIsAddDishOpen(false)} className="w-full max-w-md">
                  <form
                    onSubmit={handleCreateDish}
                    className="rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-4 shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Plus className="h-4 w-4 text-amber-400" />
                        Add New Gourmet Concession Item
                      </h3>
                      <button
                        type="button"
                        aria-label="Close"
                        onClick={() => setIsAddDishOpen(false)}
                        className="text-zinc-400 hover:text-white"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div>
                        <label htmlFor="dish-item-title" className="block text-zinc-400 mb-1">Item Title</label>
                        <input
                          id="dish-item-title"
                          type="text"
                          required
                          value={newDish.name}
                          onChange={(e) => setNewDish({ ...newDish, name: e.target.value })}
                          placeholder="e.g. White Truffle Wagyu Sliders"
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="dish-category" className="block text-zinc-400 mb-1">Category</label>
                          <select
                            id="dish-category"
                            value={newDish.category}
                            onChange={(e) => setNewDish({ ...newDish, category: e.target.value })}
                            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white focus:outline-none"
                          >
                            <option value="POPCORN">POPCORN</option>
                            <option value="HOT_FOOD">HOT_FOOD</option>
                            <option value="BEVERAGES">BEVERAGES</option>
                            <option value="SWEETS">SWEETS</option>
                            <option value="CHAMPAGNE">CHAMPAGNE</option>
                          </select>
                        </div>
                        <div>
                          <label htmlFor="dish-price-usd" className="block text-zinc-400 mb-1">Price (USD)</label>
                          <input
                            id="dish-price-usd"
                            type="number"
                            step="0.5"
                            required
                            value={newDish.price}
                            onChange={(e) => setNewDish({ ...newDish, price: parseFloat(e.target.value) })}
                            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="dish-calories" className="block text-zinc-400 mb-1">Calories</label>
                          <input
                            id="dish-calories"
                            type="number"
                            value={newDish.calories}
                            onChange={(e) => setNewDish({ ...newDish, calories: parseInt(e.target.value) })}
                            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="dish-dietary-tag" className="block text-zinc-400 mb-1">Dietary Tag</label>
                          <select
                            id="dish-dietary-tag"
                            value={newDish.dietary}
                            onChange={(e) => setNewDish({ ...newDish, dietary: e.target.value })}
                            className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white"
                          >
                            <option value="Gluten-Free">Gluten-Free</option>
                            <option value="Vegan">Vegan</option>
                            <option value="Halal">Halal</option>
                            <option value="Artisanal Organic">Artisanal Organic</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="dish-description" className="block text-zinc-400 mb-1">Description</label>
                        <textarea
                          id="dish-description"
                          rows={2}
                          value={newDish.description}
                          onChange={(e) => setNewDish({ ...newDish, description: e.target.value })}
                          placeholder="Culinary preparation details..."
                          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-white"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setIsAddDishOpen(false)}
                        className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                      >
                        Save Offering
                      </button>
                    </div>
                  </form>
                </Modal>
              )}
            </div>
          )}

          {/* TAB 4: MOVIE & THEATRE / SEAT MANAGER */}
          {activeTab === 'theatre' && (
            <div className="space-y-6">
              {/* Theatre Settings Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-400">
                    <span>Auditorium Selector</span>
                    <Film className="h-4 w-4 text-purple-400" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableAuditoriums.map((audName, idx) => {
                      const isSelected = effectiveAuditorium === audName
                      return (
                        <button
                          key={audName}
                          onClick={() => setSelectedAuditorium(audName)}
                          title={audName}
                          className={`flex-1 min-w-[65px] py-1.5 px-2 rounded-lg text-xs font-mono font-bold transition truncate ${
                            isSelected
                              ? 'bg-purple-600 text-white shadow-md'
                              : 'bg-zinc-800 text-zinc-400 hover:text-white'
                          }`}
                        >
                          Screen {idx + 1}
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-[10px] text-zinc-400 font-mono truncate" title={effectiveAuditorium}>
                    {effectiveAuditorium}
                  </p>
                </div>

                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs font-semibold text-zinc-400">
                    <span>Distributed Redis Locks</span>
                    <Lock className="h-4 w-4 text-purple-400" />
                  </div>
                  <button
                    onClick={handleForceReleaseLocks}
                    disabled={isReleasingLocks}
                    className="w-full mt-2 py-1.5 px-3 rounded-xl bg-purple-950/60 hover:bg-purple-900 text-purple-200 border border-purple-500/40 text-xs font-bold transition flex items-center justify-center gap-2"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    <span>Release All Seat Holds</span>
                  </button>
                </div>
              </div>

              {/* Seating Tier Catalog */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-purple-400" />
                  Auditorium Seating Tiers & Base Prices
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {seatPlan?.tiers.map((t) => (
                    <div key={t.id} className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{t.name}</span>
                        <span className="font-mono text-sm font-extrabold text-emerald-400">${t.basePrice.toFixed(2)}</span>
                      </div>
                      <div className="text-[10px] font-mono text-purple-300">
                        {seatPlan.seats.filter((s) => s.tier === t.id).map((s) => s.id).join(', ') || 'No seats in this auditorium'}
                      </div>
                      <p className="text-[11px] text-zinc-400">{t.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Theatrical Slate Table */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden shadow-xl">
                <div className="p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/80">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Film className="h-4 w-4 text-purple-400" />
                    Theatrical Film Slate & Programming Allocation
                  </h3>
                  <span className="text-xs text-zinc-400 font-mono">{movies.length} Titles</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 text-zinc-400 font-mono uppercase text-[10px] border-b border-zinc-800">
                      <tr>
                        <th className="py-3 px-4">Title</th>
                        <th className="py-3 px-4">Genre</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Auditorium</th>
                        <th className="py-3 px-4">Occupancy</th>
                        <th className="py-3 px-4 text-right">Yield Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 bg-zinc-900/20">
                      {movies.slice(0, 8).map((m) => (
                        <tr key={m.id} className="hover:bg-zinc-800/30 transition">
                          <td className="py-3 px-4 font-bold text-white">{m.title}</td>
                          <td className="py-3 px-4 text-zinc-400 font-mono text-[11px]">{m.genre}</td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950/60 text-purple-300 border border-purple-500/30">
                              {m.status || 'NOW_SHOWING'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-300 font-mono text-[11px]">
                            {m.auditorium || 'Unassigned Screen'}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                            {m.occupancyRate == null ? '—' : `${m.occupancyRate}%`}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => {
                                setReallocatingMovie(m)
                                setTargetAuditorium(m.auditorium || (circuitAuditoriums[0]?.name ?? ''))
                              }}
                              className="px-2.5 py-1 rounded-lg bg-purple-900/40 hover:bg-purple-800/60 text-purple-200 text-[10px] font-semibold border border-purple-500/40 transition flex items-center gap-1 ml-auto"
                            >
                              <Sliders className="h-3 w-3" />
                              Reallocate Screen
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Screen Reallocation Modal */}
      {reallocatingMovie && (
        <Modal
          label="Reallocate screen"
          onClose={() => setReallocatingMovie(null)}
          className="w-full max-w-lg rounded-2xl border border-purple-500/40 bg-zinc-950 p-6 shadow-2xl space-y-5"
        >
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-purple-400 font-mono tracking-wider">
                  Theatrical Screen Reallocation
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">{reallocatingMovie.title}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Current: <span className="font-mono text-purple-300">{reallocatingMovie.auditorium || 'Unassigned Screen'}</span> • Occupancy: <span className="font-bold text-emerald-400">{reallocatingMovie.occupancyRate == null ? '—' : `${reallocatingMovie.occupancyRate}%`}</span>
                </p>
              </div>
              <button
                aria-label="Close"
                onClick={() => setReallocatingMovie(null)}
                className="text-zinc-500 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-zinc-300">
                Select Target Auditorium & Projection Format:
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {(circuitAuditoriums.length > 0
                  ? circuitAuditoriums
                  : availableAuditoriums.map((name): Auditorium => ({ id: name, name, format: '' }))
                ).map((aud) => {
                  const isSelected = targetAuditorium === aud.name
                  const matchingMovies = movies.filter((m) => m.auditorium === aud.name)
                  const rates = matchingMovies.flatMap((m) => (m.occupancyRate == null ? [] : [m.occupancyRate]))
                  const avgOccupancy =
                    rates.length > 0 ? Math.round(rates.reduce((acc, r) => acc + r, 0) / rates.length) : null
                  return (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      key={aud.id || aud.name}
                      onClick={() => setTargetAuditorium(aud.name)}
                      className={`w-full text-left p-3 rounded-xl border cursor-pointer transition ${
                        isSelected
                          ? 'bg-purple-950/40 border-purple-500 text-white shadow-md shadow-purple-950/40 ring-1 ring-purple-500'
                          : 'bg-zinc-900/60 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-xs text-white block">{aud.name}</span>
                          <span className="text-[10px] text-zinc-400 mt-0.5 block">{aud.perk}</span>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-zinc-800 text-purple-300 border border-zinc-700">
                            {aud.format}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-zinc-800/60 text-[10px] text-zinc-500">
                        <span>{matchingMovies.length} Active Title{matchingMovies.length === 1 ? '' : 's'} Assigned</span>
                        <span className="text-emerald-400 font-mono font-semibold">Avg Occupancy: {avgOccupancy === null ? '—' : `${avgOccupancy}%`}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-800">
              <button
                onClick={() => setReallocatingMovie(null)}
                disabled={isReallocating}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-semibold transition"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReallocation}
                disabled={isReallocating || !targetAuditorium}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold transition shadow-lg shadow-purple-900/30 flex items-center gap-1.5 disabled:opacity-50"
              >
                {isReallocating ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{isReallocating ? 'Reallocating...' : 'Confirm Screen Reallocation'}</span>
              </button>
            </div>
        </Modal>
      )}
    </div>
  )
}

export default function ManagerPortalPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-zinc-500">Loading Operations Portal...</div>}>
      <ManagerPortalContent />
    </Suspense>
  )
}
