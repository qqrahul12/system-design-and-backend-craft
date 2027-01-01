'use client'

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  UtensilsCrossed,
  Sparkles,
  ShoppingBag,
  Plus,
  Minus,
  Check,
  Flame,
  Coffee,
  Heart,
  Tag,
  Info,
  Clock,
  ArrowRight,
  ShieldCheck,
  Zap,
  CreditCard,
  Wallet,
  X,
  Ticket,
  CheckCircle2,
  ChefHat,
  Truck,
  Users,
  Receipt,
  DollarSign,
  Printer,
  Store,
  ChevronDown,
  ChevronUp,
  Search,
  MapPin,
  RefreshCw,
} from 'lucide-react'
import {
  ApiError,
  concessionsService,
  formatCurrency,
  getErrorMessage,
  notifyAuthChanged,
  openLiveStream,
  ORDER_EVENTS_PATH,
  Permissions,
  rbacPolicyEngine,
  ticketService,
  walletService,
  type CheckoutPaymentMethod,
  type ConcessionCombo,
  type ConcessionDiscount,
  type ConcessionItem,
  type ConcessionOrder,
  type ConcessionQuote,
  type PlaceConcessionOrderRequest,
  type Ticket as UserTicket,
} from '@/services'
import { AlertBanner, Toast, type ToastMessage } from '@/components/ui/AlertToast'
import { Modal } from '@/components/ui/Modal'
import { SignInPromptModal } from '@/components/booking/SignInPromptModal'
import { SplitBillModal } from '@/components/split/SplitBillModal'
import { useAuth } from '@/hooks/useAuth'
import { useCheckoutKey } from '@/hooks/useCheckoutKey'
import { useConcessionsQuote } from '@/hooks/useConcessionsQuote'
import { useRemoteConfig } from '@/hooks/useRemoteConfig'
import { DIETARY_OPTIONS, QUICK_CASH_TENDERS } from '@/config'

const GENRES = ['Sci-Fi', 'Action', 'Drama', 'Epic', 'Horror', 'Romance']
const PICKUP_COUNTER = 'Express VIP Pickup Counter'
const POS_PICKUP = 'Counter Pickup'

const GENRE_KEYWORDS: [genre: string, pattern: RegExp][] = [
  ['Sci-Fi', /dune|interstellar|sci-fi|tron|matrix/i],
  ['Drama', /oppenheimer|drama|godfather/i],
  ['Horror', /horror|alien|conjuring|nosferatu/i],
  ['Epic', /epic|lord of the rings/i],
  ['Romance', /romance|love/i],
]
const genreOf = (title: string) => GENRE_KEYWORDS.find(([, pattern]) => pattern.test(title))?.[0] ?? 'Action'

type OrderStage = 'PREPARING' | 'READY' | 'DELIVERED'
const orderStage = (status: string): OrderStage =>
  status === 'DELIVERED' ? 'DELIVERED' : status === 'PREPARING' ? 'PREPARING' : 'READY'

const seatDestination = (auditorium: string, seats: string[]) =>
  `${auditorium ? `${auditorium}, ` : ''}${seats.length > 1 ? 'Seats' : 'Seat'} ${seats.join(', ')}`

interface PosReceipt {
  order: ConcessionOrder
  quote: ConcessionQuote
  cashier: string
  paymentType: PosTender
  cashTendered: number
}

type PosTender = 'CARD' | 'CASH'

const upsertOrder = (orders: ConcessionOrder[], order: ConcessionOrder) =>
  orders.some((o) => o.orderId === order.orderId)
    ? orders.map((o) => (o.orderId === order.orderId ? order : o))
    : [order, ...orders]

const playKitchenChime = (kind: 'order' | 'plated' | 'delivered') => {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    if (kind === 'order') {
      osc.frequency.setValueAtTime(440, ctx.currentTime)
      gain.gain.setValueAtTime(0.06, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.15)
    } else if (kind === 'plated') {
      osc.frequency.setValueAtTime(523.25, ctx.currentTime)
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.1)
      gain.gain.setValueAtTime(0.08, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.3)
    } else if (kind === 'delivered') {
      osc.frequency.setValueAtTime(523.25, ctx.currentTime)
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08)
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.16)
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.24)
      gain.gain.setValueAtTime(0.09, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.45)
    }
  } catch {
    // Sound is optional
  }
}

/** Price of the tray as quoted by the server. */
function QuoteLines({
  quote,
  isQuoting,
  error,
  onRetry,
  totalLabel,
}: {
  quote: ConcessionQuote | null
  isQuoting: boolean
  error: string | null
  onRetry: () => void
  totalLabel: string
}) {
  if (error) {
    return (
      <div role="alert" className="text-rose-300">
        {error}{' '}
        <button type="button" onClick={onRetry} className="font-semibold underline">
          Retry
        </button>
      </div>
    )
  }
  if (!quote) return <p className="text-zinc-500">{isQuoting ? 'Getting the price...' : 'Add items to see the price.'}</p>
  return (
    <>
      <div className="flex justify-between">
        <span>Subtotal</span>
        <span className="text-white">${quote.subtotal.toFixed(2)}</span>
      </div>
      {quote.discount > 0 && (
        <div className="flex justify-between text-amber-400">
          <span>Discount</span>
          <span>-${quote.discount.toFixed(2)}</span>
        </div>
      )}
      <div className="flex justify-between">
        <span>Tax</span>
        <span className="text-white">${quote.tax.toFixed(2)}</span>
      </div>
      <div className="flex justify-between font-bold text-sm text-white pt-1 border-t border-zinc-800">
        <span>{totalLabel}</span>
        <span className="text-emerald-400 font-mono">${quote.total.toFixed(2)}</span>
      </div>
    </>
  )
}

function ConcessionsContent() {
  const searchParams = useSearchParams()
  const movieParam = searchParams.get('movie')
  const seatsParam = searchParams.get('seats')
  const auditoriumParam = searchParams.get('auditorium')
  const { get: getRemoteConfig, isEnabled: isFeatureEnabled } = useRemoteConfig()
  const inSeatDeliveryEnabled = isFeatureEnabled('features.in_seat_delivery', true)
  const splitBillsEnabled = isFeatureEnabled('features.split_bills', true)
  const cashTenderPresets = getRemoteConfig<number[]>('concessions.tenders', [...QUICK_CASH_TENDERS])

  const { user: currentUser, isAuthenticated } = useAuth()
  const hasDispatchPerm = rbacPolicyEngine.hasPermission(currentUser, Permissions.DISPATCH_FNB_ORDER)
  const isManager = rbacPolicyEngine.hasPermission(currentUser, Permissions.MANAGE_FNB_MENU)
  const isStaff = hasDispatchPerm || isManager
  const userId = currentUser?.userId

  const [menu, setMenu] = useState<ConcessionItem[]>([])
  const [menuError, setMenuError] = useState<string | null>(null)
  const [combos, setCombos] = useState<ConcessionCombo[]>([])
  const [selectedGenre, setSelectedGenre] = useState(movieParam ? genreOf(movieParam) : 'Action')
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [selectedDietary, setSelectedDietary] = useState('ALL')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [toast, setToast] = useState<ToastMessage | null>(null)

  // Passes of the patron, used as delivery destinations
  const [userTickets, setUserTickets] = useState<UserTicket[]>([])
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
  const [deliverySeat, setDeliverySeat] = useState(() => {
    const seats = (seatsParam ?? '').split(',').map((s) => s.trim()).filter(Boolean)
    return seats.length > 0 ? seatDestination(auditoriumParam ?? '', seats) : PICKUP_COUNTER
  })
  const activeTicket = userTickets.find((t) => t.ticketId === selectedTicketId) ?? userTickets[0] ?? null

  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false)
  const [isSignInPromptOpen, setIsSignInPromptOpen] = useState(false)
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false)
  const [isPlacingOrder, setIsPlacingOrder] = useState(false)
  const [allOrders, setAllOrders] = useState<ConcessionOrder[]>([])
  const [ordersError, setOrdersError] = useState<string | null>(null)
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null)
  const activeOrder = allOrders.find((o) => o.orderId === activeOrderId) ?? null
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false)
  const [liveStreamConnected, setLiveStreamConnected] = useState(false)
  const [isAdvancingStatus, setIsAdvancingStatus] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('WALLET')
  const [walletBalance, setWalletBalance] = useState<number | null>(null)

  // Staff see the counter terminal or the delivery run sheet, patrons the self-service studio
  const [concessionsViewMode, setConcessionsViewMode] = useState<'PATRON' | 'POS_COUNTER' | 'USHER_DISPATCH'>('PATRON')
  const effectiveViewMode = !isStaff
    ? 'PATRON'
    : !isManager && concessionsViewMode === 'POS_COUNTER'
    ? 'USHER_DISPATCH'
    : concessionsViewMode
  const [usherAuditoriumFilter, setUsherAuditoriumFilter] = useState('ALL')
  const [posCustomerType, setPosCustomerType] = useState<'WALK_UP' | 'PATRON_SEAT'>('WALK_UP')
  const [posDiscountType, setPosDiscountType] = useState<ConcessionDiscount>('NONE')
  const [cashTendered, setCashTendered] = useState(0)
  // The wallet tender would debit the cashier, so the counter takes card or cash only
  const [posPaymentType, setPosPaymentType] = useState<PosTender>('CARD')
  const [posReceipt, setPosReceipt] = useState<PosReceipt | null>(null)
  const [posSearchTerm, setPosSearchTerm] = useState('')
  const [isKitchenQueueOpen, setIsKitchenQueueOpen] = useState(false)

  const cartLines = useMemo(() => Object.entries(cart).map(([id, quantity]) => ({ id, quantity })), [cart])
  const cartItemCount = cartLines.reduce((sum, line) => sum + line.quantity, 0)
  const isPos = effectiveViewMode === 'POS_COUNTER'
  const discountType: ConcessionDiscount = isPos ? posDiscountType : 'NONE'
  const { quote, error: quoteError, isQuoting, retry: retryQuote } = useConcessionsQuote(cartLines, discountType)
  const posDestination = posCustomerType === 'WALK_UP' ? POS_PICKUP : deliverySeat.trim()
  const changeDue = quote ? Math.max(0, cashTendered - quote.total) : 0
  const isCashShort = posPaymentType === 'CASH' && quote !== null && cashTendered < quote.total

  const orderRequest: PlaceConcessionOrderRequest = isPos
    ? { items: cartLines, deliverySeat: posDestination, paymentMethod: posPaymentType, discountType }
    : { items: cartLines, deliverySeat: deliverySeat.trim(), paymentMethod }
  const checkoutKey = useCheckoutKey(JSON.stringify(orderRequest))

  const showNotice = useCallback(
    (msg: string, type: 'success' | 'error' | 'warning' | 'info' = 'success', title?: string) => {
      setToast({
        type,
        title: title || (type === 'success' ? 'Done' : type === 'error' ? 'Something Went Wrong' : 'Notice'),
        message: msg,
      })
    },
    []
  )

  const fetchMenu = useCallback(async () => {
    try {
      setMenu(await concessionsService.getMenu())
      setMenuError(null)
    } catch (err) {
      setMenuError(getErrorMessage(err, 'The menu could not be loaded'))
    }
  }, [])

  const fetchOrders = useCallback(async () => {
    try {
      const orders = await concessionsService.getOrders(isStaff ? 'all' : undefined)
      setAllOrders(orders)
      setOrdersError(null)
      const own = isStaff ? orders.find((o) => o.userId === userId) : orders[0]
      setActiveOrderId((prev) => prev ?? own?.orderId ?? null)
    } catch (err) {
      setOrdersError(getErrorMessage(err, 'The orders could not be loaded'))
    }
  }, [isStaff, userId])

  useEffect(() => {
    fetchMenu()
  }, [fetchMenu])

  useEffect(() => {
    let isCurrent = true
    concessionsService
      .recommendCombos(selectedGenre, 2)
      .then((list) => isCurrent && setCombos(list))
      .catch(() => isCurrent && setCombos([]))
    return () => {
      isCurrent = false
    }
  }, [selectedGenre])

  useEffect(() => {
    setConcessionsViewMode(isManager ? 'POS_COUNTER' : hasDispatchPerm ? 'USHER_DISPATCH' : 'PATRON')
  }, [isManager, hasDispatchPerm])

  // Orders and their live updates belong to an account
  useEffect(() => {
    if (!isAuthenticated) {
      setAllOrders([])
      setActiveOrderId(null)
      return
    }
    fetchOrders()
    const source = openLiveStream(ORDER_EVENTS_PATH)
    source.onopen = () => setLiveStreamConnected(true)
    source.onerror = () => setLiveStreamConnected(false)
    source.onresume = fetchOrders
    source.addEventListener('order-update', (e: MessageEvent) => {
      try {
        const updated = JSON.parse(e.data) as ConcessionOrder
        setAllOrders((prev) => upsertOrder(prev, updated))
        const stage = orderStage(updated.status)
        if (stage === 'READY') playKitchenChime('plated')
        if (stage === 'DELIVERED') playKitchenChime('delivered')
      } catch {
        // Ignore a malformed event
      }
    })
    return () => {
      source.close()
      setLiveStreamConnected(false)
    }
  }, [isAuthenticated, fetchOrders])

  useEffect(() => {
    if (!isAuthenticated) {
      setUserTickets([])
      return
    }
    ticketService
      .getTickets()
      .then((tickets) => {
        setUserTickets(tickets)
        // The booking page links here with the seats it just sold
        const linked = movieParam && tickets.find((t) => t.movieTitle.toLowerCase() === movieParam.toLowerCase())
        const ticket = linked || tickets[0]
        if (!ticket) return
        setSelectedTicketId(ticket.ticketId)
        if (!seatsParam && ticket.seats.length > 0) setDeliverySeat(seatDestination(ticket.auditorium, ticket.seats))
      })
      .catch((err) => showNotice(getErrorMessage(err, 'Your passes could not be loaded'), 'error'))
  }, [isAuthenticated, movieParam, seatsParam, showNotice])

  // Runs again after every purchase, because useAuth reloads the user then
  useEffect(() => {
    if (!currentUser) {
      setWalletBalance(null)
      return
    }
    walletService
      .getWalletSummary()
      .then((w) => setWalletBalance(w.balance))
      .catch(() => setWalletBalance(null))
  }, [currentUser])

  const handleSelectTicket = (ticket: UserTicket) => {
    setSelectedTicketId(ticket.ticketId)
    if (ticket.seats.length > 0) setDeliverySeat(seatDestination(ticket.auditorium, ticket.seats))
    setSelectedGenre(genreOf(ticket.movieTitle))
    showNotice(`Active pass switched to "${ticket.movieTitle}". F&B pairings recalculated.`)
  }

  const handleSelectSeatDestination = (destination: string) => {
    setDeliverySeat(destination)
    showNotice(`Delivery destination set to: ${destination}`)
  }

  const addToCart = (item: ConcessionItem) => {
    setCart((prev) => ({ ...prev, [item.id]: (prev[item.id] || 0) + 1 }))
    showNotice(`Added ${item.name} to order`)
  }

  const decrementCart = (itemId: string) => {
    setCart(({ [itemId]: current = 0, ...rest }) => (current <= 1 ? rest : { ...rest, [itemId]: current - 1 }))
  }

  const addComboToCart = (combo: ConcessionCombo) => {
    setCart((prev) => {
      const updated = { ...prev }
      combo.items.forEach((item) => {
        updated[item.id] = (updated[item.id] || 0) + 1
      })
      return updated
    })
    showNotice(`Added ${combo.name} combo to order!`)
  }

  const handleAdvanceStatus = async (targetStatus: string, orderId: string) => {
    if (isAdvancingStatus) return
    setIsAdvancingStatus(true)
    try {
      const updated = await concessionsService.updateOrderStatus(orderId, targetStatus)
      setAllOrders((prev) => upsertOrder(prev, updated))
      showNotice(`Order #${orderId} status updated: ${updated.status}`)
    } catch (err) {
      showNotice(getErrorMessage(err, 'The order status could not be updated'), 'error')
    } finally {
      setIsAdvancingStatus(false)
    }
  }

  const handlePlaceOrder = async () => {
    if (!quote || isPlacingOrder) return
    if (!isAuthenticated) {
      setIsCheckoutOpen(false)
      setIsSignInPromptOpen(true)
      return
    }
    if (!orderRequest.deliverySeat) {
      showNotice('Enter where the order should be delivered.', 'warning')
      return
    }

    setIsPlacingOrder(true)
    try {
      // One call charges and sends the order to the kitchen. The server sets the price.
      const order = await concessionsService.placeOrder(orderRequest, checkoutKey.getKey())
      checkoutKey.renew()
      setAllOrders((prev) => upsertOrder(prev, order))
      setActiveOrderId(order.orderId)
      setCart({})
      setIsCheckoutOpen(false)
      playKitchenChime('order')
      notifyAuthChanged()
      if (isPos) {
        setPosReceipt({
          order,
          quote,
          cashier: currentUser?.fullName || currentUser?.name || 'Staff',
          paymentType: posPaymentType,
          cashTendered,
        })
        setCashTendered(0)
        setPosDiscountType('NONE')
      }
      showNotice(`Order ${order.orderId} for $${order.totalAmount.toFixed(2)} was sent to the kitchen.`, 'success', 'Order Confirmed')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setIsSignInPromptOpen(true)
      if (err instanceof ApiError && err.status === 409) fetchMenu()
      showNotice(
        getErrorMessage(err, 'The order could not be placed. You can safely try again.'),
        'error',
        'Order Failed'
      )
    } finally {
      setIsPlacingOrder(false)
    }
  }

  const categories = ['ALL', ...Array.from(new Set(menu.map((i) => i.category)))]
  const categoryLabel = (id: string) => (id === 'ALL' ? 'All Items' : id.replace(/_/g, ' '))
  const inCategory = (item: ConcessionItem) => selectedCategory === 'ALL' || item.category === selectedCategory

  const filteredMenu = menu.filter(
    (item) =>
      inCategory(item) &&
      (selectedDietary === 'ALL' ||
        (item.dietary ?? []).some((t) => t.toLowerCase() === selectedDietary.toLowerCase()))
  )
  const posTerm = posSearchTerm.trim().toLowerCase()
  const filteredPosMenu = menu.filter(
    (item) =>
      inCategory(item) &&
      (item.name.toLowerCase().includes(posTerm) || (item.category ?? '').toLowerCase().includes(posTerm))
  )

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-16">
      {/* Toast Notification */}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {menuError && <AlertBanner type="error" title="Menu Unavailable" message={menuError} />}
      {ordersError && <AlertBanner type="error" title="Orders Unavailable" message={ordersError} />}

      {/* Role / Mode Switcher Pill (Strictly for Staff: Managers & Ushers) */}
      {isStaff && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800/80 p-2.5 rounded-2xl">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs font-semibold text-zinc-300">
              {effectiveViewMode === 'USHER_DISPATCH'
                ? 'Auditorium Usher Delivery Run Sheet'
                : effectiveViewMode === 'POS_COUNTER'
                ? 'Cinema Manager Counter POS Terminal'
                : 'Patron Self-Service F&B Studio'}
            </span>
            {currentUser && (
              <span className="text-[10px] font-mono text-zinc-500 bg-zinc-800 px-2 py-0.5 rounded border border-zinc-700">
                Staff: {currentUser.roleDisplayName || currentUser.role}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => setConcessionsViewMode('PATRON')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                effectiveViewMode === 'PATRON'
                  ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              <span>Patron View</span>
            </button>

            {isManager && (
              <button
                onClick={() => setConcessionsViewMode('POS_COUNTER')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  effectiveViewMode === 'POS_COUNTER'
                    ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 font-bold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Store className="h-3.5 w-3.5" />
                <span>Counter POS (Manager)</span>
              </button>
            )}

            <button
              onClick={() => setConcessionsViewMode('USHER_DISPATCH')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                effectiveViewMode === 'USHER_DISPATCH'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>Delivery Checklist (Usher)</span>
            </button>
          </div>
        </div>
      )}

      {effectiveViewMode === 'USHER_DISPATCH' ? (
        <div className="space-y-6 animate-fade-in">
          {/* Usher Delivery Header */}
          <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-950/40 via-zinc-900 to-zinc-950 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                <Truck className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-white">Auditorium Usher In-Seat Delivery Run Sheet</h2>
                  <span className="text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded font-mono font-bold">
                    DISPATCH ACTIVE
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Assigned Usher: <span className="font-semibold text-zinc-200">{currentUser?.fullName || currentUser?.name || 'Auditorium Usher'}</span> • Live KDS Kitchen Orders Ready for Seat Hand-Off
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchOrders()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 border border-zinc-700 transition"
              >
                <RefreshCw className="h-3.5 w-3.5 text-zinc-400" />
                <span>Refresh Run Sheet</span>
              </button>
            </div>
          </div>

          {/* Auditorium Filter Tabs (Dynamically derived from live database orders) */}
          {(() => {
            const audSet = new Set<string>()
            allOrders.forEach((o) => {
              const seat = o.deliverySeat || ''
              if (seat.toLowerCase().includes('counter')) {
                audSet.add('Counter')
              } else if (seat.includes('—')) {
                audSet.add(seat.split('—')[0].trim())
              } else if (seat.includes(',')) {
                audSet.add(seat.split(',')[0].trim())
              }
            })
            const filterTabs = [
              { id: 'ALL', label: 'All Auditoriums' },
              ...Array.from(audSet).map((aud) => ({
                id: aud,
                label: aud === 'Counter' ? 'VIP Counter Pickups' : aud,
              })),
            ]
            return (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setUsherAuditoriumFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 ${
                      usherAuditoriumFilter === tab.id
                        ? 'bg-amber-500 text-black font-bold shadow-md shadow-amber-500/20'
                        : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )
          })()}

          {/* Delivery Run Sheet Cards */}
          {allOrders.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-12 text-center text-zinc-500 space-y-2">
              <UtensilsCrossed className="h-8 w-8 mx-auto text-zinc-600" />
              <p className="text-sm font-semibold text-zinc-400">No In-Seat Delivery Orders Active</p>
              <p className="text-xs text-zinc-600">Live theatrical concessions orders placed by patrons or counter staff will appear here in real-time.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allOrders
                .filter((ord) => {
                  if (usherAuditoriumFilter === 'ALL') return true
                  if (usherAuditoriumFilter === 'Counter') return (ord.deliverySeat || '').toLowerCase().includes('counter')
                  return (ord.deliverySeat || '').includes(usherAuditoriumFilter)
                })
              .map((ord) => {
                const isReady = orderStage(ord.status) === 'READY'
                const isDelivered = ord.status === 'DELIVERED'
                return (
                  <div
                    key={ord.orderId}
                    className={`rounded-2xl p-5 border space-y-4 transition ${
                      isReady
                        ? 'bg-amber-950/20 border-amber-500/50 shadow-lg shadow-amber-950/30'
                        : isDelivered
                        ? 'bg-zinc-900/40 border-zinc-800 opacity-75'
                        : 'bg-zinc-900 border-zinc-800'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3 border-b border-zinc-800/80 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-400 text-sm">
                            {ord.orderId}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isDelivered
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                : isReady
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 animate-pulse'
                                : 'bg-purple-500/10 text-purple-400 border border-purple-500/30'
                            }`}
                          >
                            {isDelivered ? '✓ DELIVERED' : isReady ? 'HOT & READY FOR RUNNER' : 'CHEF PREPPING'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase font-bold text-zinc-500 block">
                          Destination
                        </span>
                        <span className="text-xs font-mono font-bold text-amber-400">
                          {ord.deliverySeat}
                        </span>
                      </div>
                    </div>

                    {/* Items Checklist */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        Items On Runner Tray:
                      </div>
                      <div className="space-y-1 text-xs">
                        {(ord.items || []).map((it, idx) => (
                          <div key={idx} className="flex items-center justify-between py-0.5 text-zinc-300">
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                              <strong className="text-white font-mono">{it.quantity}x</strong> {it.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                      <span className="text-[11px] text-zinc-400 flex items-center gap-1">
                        <Clock className="h-3 w-3 text-amber-400" />
                        {isDelivered
                          ? 'Hand-off complete'
                          : isReady
                          ? 'Plated, waiting for hand-off'
                          : `In prep (~${ord.estimatedMinutes}m)`}
                      </span>

                      {!isDelivered ? (
                        <button
                          onClick={() => handleAdvanceStatus(isReady ? 'DELIVERED' : 'PLATED', ord.orderId)}
                          disabled={isAdvancingStatus}
                          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition active:scale-95 ${
                            isReady
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-black shadow-lg shadow-emerald-500/20'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isReady ? 'Mark Delivered to Cup Holder' : 'Mark Plated in Kitchen'}</span>
                        </button>
                      ) : (
                        <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ) : effectiveViewMode === 'POS_COUNTER' ? (
        <div className="space-y-6">
          {/* POS Terminal Status Bar */}
          <div className="rounded-2xl border border-purple-500/40 bg-gradient-to-r from-purple-950/40 via-zinc-900 to-zinc-950 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
                <Store className="h-5 w-5 text-purple-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-white">Box Office Concession POS</h2>
                  <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono">
                    {liveStreamConnected ? 'KDS LIVE' : 'KDS OFFLINE'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Operator: <span className="font-semibold text-zinc-200">{currentUser?.fullName || currentUser?.name || 'Staff Cashier'}</span> ({currentUser?.roleDisplayName || currentUser?.role || 'Staff'})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsKitchenQueueOpen(!isKitchenQueueOpen)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-200 border border-zinc-700 transition"
              >
                <ChefHat className="h-3.5 w-3.5 text-amber-400" />
                <span>Kitchen Queue ({allOrders.length})</span>
              </button>

              <button
                onClick={() => setCart({})}
                disabled={cartItemCount === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-xs font-semibold text-rose-300 border border-rose-500/30 transition disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                <span>Clear Tray</span>
              </button>
            </div>
          </div>

          {/* Kitchen Display System (KDS) Live Drawer */}
          {isKitchenQueueOpen && (
            <div className="rounded-2xl border border-amber-500/30 bg-zinc-950/90 p-4 space-y-3 animate-fade-in">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ChefHat className="h-4 w-4" />
                  Live Kitchen Display System (KDS) Queue
                </span>
                <span className="text-[11px] text-zinc-500 font-mono">
                  {allOrders.filter((o) => o.status !== 'DELIVERED').length} in preparation
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-60 overflow-y-auto pr-1">
                {allOrders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-start">
                      <span className="font-mono font-bold text-white">{ord.orderId}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        ord.status === 'DELIVERED'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : ord.status === 'READY' || ord.status === 'PLATED'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          : 'bg-purple-500/10 text-purple-400 border border-purple-500/30'
                      }`}>
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      Dest: <strong className="text-zinc-200">{ord.deliverySeat}</strong>
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      Total: ${ord.totalAmount.toFixed(2)}
                    </div>
                    {ord.status === 'PREPARING' && (
                      <button
                        onClick={() => handleAdvanceStatus('PLATED', ord.orderId)}
                        disabled={isAdvancingStatus}
                        className="w-full py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-[10px] border border-amber-500/40 transition"
                      >
                        Mark Ready for Delivery
                      </button>
                    )}
                    {(ord.status === 'READY' || ord.status === 'PLATED') && (
                      <button
                        onClick={() => handleAdvanceStatus('DELIVERED', ord.orderId)}
                        disabled={isAdvancingStatus}
                        className="w-full py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold text-[10px] border border-emerald-500/40 transition"
                      >
                        Mark Delivered to Seat
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2-Column POS Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 7 Columns: Fast Tap Concessions Catalog */}
            <div className="lg:col-span-7 space-y-4">
              {/* Category Pills & Search */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <input
                    type="text"
                    value={posSearchTerm}
                    onChange={(e) => setPosSearchTerm(e.target.value)}
                    aria-label="Search the menu"
                    placeholder="Search snacks, drinks, combos..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
                  />
                  {posSearchTerm && (
                    <button
                      aria-label="Clear search"
                      onClick={() => setPosSearchTerm('')}
                      className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                        selectedCategory === cat
                          ? 'bg-purple-600 text-white shadow-sm shadow-purple-600/40 font-bold'
                          : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                      }`}
                    >
                      {categoryLabel(cat)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fast Tap Item Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filteredPosMenu.map((item) => {
                  const qty = cart[item.id] || 0
                  return (
                    <button
                      key={item.id}
                      disabled={item.inStock === false}
                      onClick={() => addToCart(item)}
                      className="disabled:opacity-40 relative p-3.5 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800/90 border border-zinc-800 hover:border-purple-500/50 transition-all text-left flex flex-col justify-between h-32 active:scale-95 group shadow-sm"
                    >
                      {qty > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-purple-600 text-white text-[11px] font-bold flex items-center justify-center shadow-md">
                          {qty}
                        </span>
                      )}
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xl">{item.icon || '🍿'}</span>
                          <span className="font-mono font-bold text-emerald-400 text-xs">
                            ${item.price.toFixed(2)}
                          </span>
                        </div>
                        <h4 className="font-bold text-white text-xs mt-1.5 line-clamp-1 group-hover:text-purple-300 transition">
                          {item.name}
                        </h4>
                        <p className="text-[10px] text-zinc-500 mt-0.5">{item.calories} kcal</p>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-zinc-400 pt-1 border-t border-zinc-800/60">
                        <span className="uppercase text-[9px] text-zinc-500 font-mono">{item.category}</span>
                        <span className="text-purple-400 font-bold group-hover:translate-x-0.5 transition">+ Add</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Right 5 Columns: Register Tape & Payment Terminal */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-4 shadow-xl">
                {/* Customer & Destination Ingest */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5 text-purple-400" />
                      Register Tape
                    </span>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {new Date().toLocaleTimeString()}
                    </span>
                  </div>

                  {/* Destination Mode */}
                  <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setPosCustomerType('WALK_UP')
                      }}
                      className={`py-1 rounded-lg font-semibold transition ${
                        posCustomerType === 'WALK_UP'
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Walk-up Counter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPosCustomerType('PATRON_SEAT')
                        setDeliverySeat('')
                      }}
                      className={`py-1 rounded-lg font-semibold transition ${
                        posCustomerType === 'PATRON_SEAT'
                          ? 'bg-purple-600 text-white font-bold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Theater Seat In-Seat
                    </button>
                  </div>

                  {/* If in-seat selected: Patron selector chips */}
                  {posCustomerType === 'PATRON_SEAT' && (
                    <div className="space-y-2 p-2.5 rounded-xl bg-zinc-900/60 border border-zinc-800">
                      <label htmlFor="pos-destination" className="text-[10px] font-bold text-zinc-400 uppercase">
                        Auditorium and Seat:
                      </label>
                      <input
                        id="pos-destination"
                        type="text"
                        value={deliverySeat}
                        onChange={(e) => setDeliverySeat(e.target.value)}
                        placeholder="e.g. Auditorium 1, Seat C3"
                        className="w-full text-xs px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-white focus:outline-none focus:border-purple-500"
                      />
                    </div>
                  )}
                </div>

                {/* Itemized Tray Items */}
                <div className="border-t border-zinc-800/80 pt-3 space-y-2 max-h-48 overflow-y-auto pr-1">
                  {cartItemCount === 0 ? (
                    <div className="text-center py-6 text-zinc-500 text-xs">
                      No items on register tape. Tap catalog items to add.
                    </div>
                  ) : (
                    Object.entries(cart).map(([itemId, qty]) => {
                      const item = menu.find((i) => i.id === itemId)
                      if (!item) return null
                      return (
                        <div key={itemId} className="flex items-center justify-between text-xs pt-1">
                          <div className="flex-1 pr-2">
                            <span className="font-semibold text-white block truncate">{item.name}</span>
                            <span className="text-[10px] text-zinc-500 font-mono">${item.price.toFixed(2)} ea</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              aria-label={`Remove one ${item.name}`}
                              onClick={() => decrementCart(itemId)}
                              className="h-5 w-5 rounded bg-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="font-mono font-bold text-white text-xs w-4 text-center">{qty}</span>
                            <button
                              aria-label={`Add one ${item.name}`}
                              onClick={() => addToCart(item)}
                              className="h-5 w-5 rounded bg-zinc-800 text-purple-400 hover:text-white flex items-center justify-center"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <span className="font-mono font-bold text-emerald-400 w-12 text-right ml-1">
                              ${(item.price * qty).toFixed(2)}
                            </span>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                {/* Discount & Comps */}
                <div className="border-t border-zinc-800/80 pt-3 space-y-1.5">
                  <div className="text-[10px] font-bold text-zinc-400 uppercase">Apply POS Discount:</div>
                  <div className="grid grid-cols-3 gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPosDiscountType('NONE')}
                      className={`py-1 rounded font-semibold border transition ${
                        posDiscountType === 'NONE'
                          ? 'bg-zinc-800 text-white border-zinc-600'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                      }`}
                    >
                      None
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosDiscountType('STAFF_20')}
                      className={`py-1 rounded font-semibold border transition ${
                        posDiscountType === 'STAFF_20'
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                      }`}
                    >
                      Staff (-20%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosDiscountType('VIP_COMP')}
                      className={`py-1 rounded font-semibold border transition ${
                        posDiscountType === 'VIP_COMP'
                          ? 'bg-purple-500/20 text-purple-300 border-purple-500/50'
                          : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                      }`}
                    >
                      VIP Comp (Free)
                    </button>
                  </div>
                </div>

                {/* Tender & Payment Selection */}
                <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                  <div className="text-[10px] font-bold text-zinc-400 uppercase">Payment Tender:</div>
                  <div className="grid grid-cols-2 gap-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setPosPaymentType('CARD')}
                      className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1 border transition ${
                        posPaymentType === 'CARD'
                          ? 'bg-purple-600 text-white border-purple-500 font-bold'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                      }`}
                    >
                      <CreditCard className="h-3 w-3" />
                      <span>Card POS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPosPaymentType('CASH')
                        setCashTendered(quote ? Math.ceil(quote.total) : 0)
                      }}
                      className={`py-1.5 rounded-lg font-semibold flex items-center justify-center gap-1 border transition ${
                        posPaymentType === 'CASH'
                          ? 'bg-emerald-600 text-white border-emerald-500 font-bold'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                      }`}
                    >
                      <DollarSign className="h-3 w-3" />
                      <span>Cash</span>
                    </button>
                  </div>

                  {/* Cash Drawer Calculator */}
                  {posPaymentType === 'CASH' && (
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2 text-xs">
                      <div className="flex items-center justify-between text-zinc-400">
                        <span>Quick Tender:</span>
                        <div className="flex gap-1">
                          {(Array.isArray(cashTenderPresets) && cashTenderPresets.length > 0 ? cashTenderPresets : QUICK_CASH_TENDERS).map((amt) => (
                            <button
                              key={amt}
                              type="button"
                              onClick={() => setCashTendered(amt)}
                              className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-mono text-[11px]"
                            >
                              ${amt}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-400">Cash Received:</span>
                        <input
                          type="number"
                          step="0.01"
                          aria-label="Cash received"
                          value={cashTendered || ''}
                          onChange={(e) => setCashTendered(parseFloat(e.target.value) || 0)}
                          className="w-24 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white font-mono text-right font-bold text-xs"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-zinc-800 font-bold text-sm">
                        <span className="text-zinc-300">Change Due:</span>
                        <span className="text-emerald-400 font-mono">
                          {isCashShort ? 'Not enough cash' : `$${changeDue.toFixed(2)}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Subtotal, Tax & Final Price */}
                <div className="border-t border-zinc-800/80 pt-3 space-y-1 text-xs">
                  <QuoteLines
                    quote={quote}
                    isQuoting={isQuoting}
                    error={quoteError}
                    onRetry={retryQuote}
                    totalLabel="Amount Due"
                  />
                </div>

                {/* Tender Action Button */}
                <button
                  onClick={handlePlaceOrder}
                  disabled={!quote || isPlacingOrder || isCashShort}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 hover:from-purple-500 to-indigo-600 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-600/30 transition active:scale-95 disabled:opacity-50"
                >
                  {isPlacingOrder
                    ? 'Transmitting to Kitchen...'
                    : `⚡ Tender & Send to Kitchen${quote ? ` ($${quote.total.toFixed(2)})` : ''}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#222] pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-amber-500 to-rose-600 text-white shadow-lg shadow-rose-500/20">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              CineMind Gourmet F&B Studio
            </h1>
            <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400 border border-amber-500/20">
              AI Sensory Pairings
            </span>
          </div>
          <p className="mt-1.5 text-sm text-[#888]">
            {movieParam ? (
              <span>
                Personalized culinary pairings for <strong className="text-white">{movieParam}</strong> {seatsParam ? `(Seat ${seatsParam})` : ''}.
              </span>
            ) : (
              'Recommendations matching snacks and beverages to movie genres.'
            )}
          </p>
        </div>

        {/* Live Cart Floating Pill */}
        <button
          onClick={() => setIsCheckoutOpen(true)}
          className="flex items-center gap-3 bg-[#141414] border border-[#2a2a2a] hover:border-amber-500/40 rounded-xl px-4 py-2.5 shadow transition active:scale-95"
        >
          <div className="relative">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            {cartItemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-black">
                {cartItemCount}
              </span>
            )}
          </div>
          <div className="text-left text-xs">
            <p className="font-semibold text-white">Your Tray{quote && ` ($${quote.total.toFixed(2)})`}</p>
            <p className="text-[10px] text-[#666]">{cartItemCount} gourmet items</p>
          </div>
        </button>
      </div>

      {/* Live Kitchen Order Tracker (if an order was placed) */}
      {activeOrder && (
        <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-950/30 via-zinc-900 to-zinc-950 p-6 space-y-4 shadow-xl animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2.5">
              <ChefHat className="h-5 w-5 text-amber-400 animate-bounce" />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white">Active Order: {activeOrder.orderId}</h3>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                      liveStreamConnected
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/40'
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        liveStreamConnected ? 'bg-emerald-400 animate-ping' : 'bg-zinc-500'
                      }`}
                    />
                    {liveStreamConnected ? 'Live Kitchen Updates' : 'Offline'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 font-mono">Destination: {activeOrder.deliverySeat}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-amber-300 font-mono bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-500/20">
                {orderStage(activeOrder.status) === 'DELIVERED'
                  ? 'DELIVERED'
                  : orderStage(activeOrder.status) === 'READY'
                  ? 'READY FOR DELIVERY (~1 MIN)'
                  : `PREP IN PROGRESS (~${activeOrder.estimatedMinutes} MIN)`}
              </span>

              {/* Expediter Stage Fast-Forward Controls (Restricted to DISPATCH_FNB_ORDER Permission) */}
              {isStaff && orderStage(activeOrder.status) === 'PREPARING' && (
                <button
                  onClick={() => handleAdvanceStatus('PLATED', activeOrder.orderId)}
                  disabled={isAdvancingStatus}
                  className="flex items-center gap-1 rounded-xl bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 transition"
                >
                  <Sparkles className="h-3 w-3" /> Mark Plated
                </button>
              )}
              {isStaff && orderStage(activeOrder.status) === 'READY' && (
                <button
                  onClick={() => handleAdvanceStatus('DELIVERED', activeOrder.orderId)}
                  disabled={isAdvancingStatus}
                  className="flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 transition"
                >
                  <Truck className="h-3 w-3" /> Mark Delivered
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsOrderHistoryOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-zinc-800 border border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-300 hover:text-white transition"
              >
                <Clock className="h-3.5 w-3.5 text-amber-400" /> Order History ({allOrders.length})
              </button>

              <Link
                href="/tickets"
                className="flex items-center gap-1.5 rounded-xl bg-purple-600/30 border border-purple-500/40 px-3 py-1 text-xs font-semibold text-purple-300 hover:bg-purple-600/40 transition"
              >
                <Ticket className="h-3.5 w-3.5" /> View Pass Wallet
              </Link>

              {splitBillsEnabled && (
                <button
                  type="button"
                  onClick={() => setIsSplitModalOpen(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600/30 border border-indigo-500/40 px-3 py-1 text-xs font-semibold text-indigo-300 hover:bg-indigo-600/40 transition active:scale-95"
                >
                  <Users className="h-3.5 w-3.5 text-indigo-400" /> Split F&B Bill (SplitMoney)
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs pt-1">
            {/* Step 1: Order Verified */}
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                ✓
              </div>
              <div>
                <p className="font-bold text-white">Order Received</p>
                <p className="text-zinc-500 text-[10px]">Payment verified & routed to kitchen</p>
              </div>
            </div>

            {/* Step 2: Artisanal Batch Prep */}
            <div className="flex items-center gap-2.5">
              <div
                className={`h-8 w-8 rounded-full flex items-center justify-center font-bold ${
                  orderStage(activeOrder.status) === 'READY' || orderStage(activeOrder.status) === 'DELIVERED'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-amber-500/20 text-amber-400 animate-pulse'
                }`}
              >
                {orderStage(activeOrder.status) === 'READY' || orderStage(activeOrder.status) === 'DELIVERED' ? '✓' : '2'}
              </div>
              <div>
                <p
                  className={`font-bold ${
                    orderStage(activeOrder.status) === 'PREPARING'
                      ? 'text-amber-300'
                      : orderStage(activeOrder.status) === 'READY' || orderStage(activeOrder.status) === 'DELIVERED'
                      ? 'text-emerald-400'
                      : 'text-zinc-400'
                  }`}
                >
                  Artisanal Batch Prep
                </p>
                <p className="text-zinc-500 text-[10px]">
                  {orderStage(activeOrder.status) === 'PREPARING'
                    ? 'Truffle infusion & beverage tapping'
                    : 'Plated & thermal wrapped'}
                </p>
              </div>
            </div>

            {/* Step 3: In-Theater Delivery */}
            <div className="flex items-center gap-2.5">
              <div
                className={`h-8 w-8 rounded-full flex items-center justify-center font-bold ${
                  orderStage(activeOrder.status) === 'DELIVERED'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : orderStage(activeOrder.status) === 'READY'
                    ? 'bg-amber-500/20 text-amber-300 animate-bounce'
                    : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {orderStage(activeOrder.status) === 'DELIVERED' ? '✓' : <Truck className="h-4 w-4" />}
              </div>
              <div>
                <p
                  className={`font-bold ${
                    orderStage(activeOrder.status) === 'DELIVERED'
                      ? 'text-emerald-400'
                      : orderStage(activeOrder.status) === 'READY'
                      ? 'text-amber-300'
                      : 'text-zinc-400'
                  }`}
                >
                  In-Theater Delivery
                </p>
                <p className="text-zinc-500 text-[10px]">
                  {orderStage(activeOrder.status) === 'DELIVERED'
                    ? `Hand-delivered to ${activeOrder.deliverySeat}!`
                    : orderStage(activeOrder.status) === 'READY'
                    ? `Usher en route to ${activeOrder.deliverySeat}`
                    : `Dispatches when plated`}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Theatrical Pass & In-Seat Delivery Card */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-zinc-950 via-zinc-900 to-amber-950/20 p-5 shadow-xl">
        {/* Subtle background glow */}
        <div className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-amber-500/10 blur-3xl" />

        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 shadow-inner">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white tracking-wide">Active Theatrical Pass & Seat Delivery</h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Seat-Connected
                </span>
              </div>
              <p className="text-xs text-zinc-400">
                Gourmet treats, chef bites, and craft beverages are delivered directly to your seat before showtime.
              </p>
            </div>
          </div>

          {/* Booking Switcher: Clean luxury dropdown instead of multi-row button sprawl */}
          {userTickets.length > 1 && (
            <div className="flex items-center gap-2 self-start sm:self-auto bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700 rounded-xl px-3 py-1.5 shadow-sm transition">
              <span className="text-[11px] font-medium text-zinc-400 shrink-0">Switch Pass:</span>
              <div className="relative">
                <select
                  aria-label="Switch pass"
                  value={activeTicket?.ticketId || ''}
                  onChange={(e) => {
                    const found = userTickets.find((t) => t.ticketId === e.target.value)
                    if (found) handleSelectTicket(found)
                  }}
                  className="appearance-none bg-transparent pr-7 text-xs font-semibold text-amber-300 hover:text-amber-200 focus:outline-none cursor-pointer"
                >
                  {userTickets.map((t) => (
                    <option key={t.ticketId} value={t.ticketId} className="bg-zinc-900 text-zinc-200">
                      {t.movieTitle} — {t.auditorium} ({t.seats.join(', ')})
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-amber-400" />
              </div>
              <span className="text-[10px] font-mono text-zinc-500 pl-1 border-l border-zinc-800 hidden md:inline">
                {userTickets.length} active
              </span>
            </div>
          )}
        </div>

        {/* Pass Details & Delivery Destination */}
        {activeTicket ? (
          <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Screening Details: 7 columns */}
            <div className="lg:col-span-7 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-white tracking-tight">{activeTicket.movieTitle}</span>
                {activeTicket.format && (
                  <span className="rounded-md bg-purple-500/20 px-2 py-0.5 text-[10px] font-mono font-semibold text-purple-300 border border-purple-500/30">
                    {activeTicket.format}
                  </span>
                )}
                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-mono text-zinc-300 border border-zinc-700">
                  {activeTicket.auditorium}
                </span>
                <span className="text-xs text-zinc-400">
                  • {activeTicket.showTime}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span>Reserved Seats:</span>
                <span className="font-mono font-semibold text-amber-300">
                  {activeTicket.seats.join(', ')}
                </span>
                <span className="text-zinc-600">|</span>
                <span>Current Destination:</span>
                <span className="font-mono text-emerald-400 font-semibold">{deliverySeat}</span>
              </div>
            </div>

            {/* Delivery Destination Segmented Control: 5 columns */}
            <div className="lg:col-span-5 flex flex-col gap-1.5 lg:items-end">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Deliver Concessions To:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {inSeatDeliveryEnabled && activeTicket.seats && activeTicket.seats.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectSeatDestination(
                        seatDestination(activeTicket.auditorium, activeTicket.seats)
                      )
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                      deliverySeat ===
                      seatDestination(activeTicket.auditorium, activeTicket.seats)
                        ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-sm shadow-amber-500/30'
                        : 'bg-zinc-800/80 text-zinc-300 border-zinc-700/80 hover:bg-zinc-700 hover:text-white'
                    }`}
                  >
                    All Seats ({activeTicket.seats.join(', ')})
                  </button>
                )}

                {inSeatDeliveryEnabled && activeTicket.seats &&
                  activeTicket.seats.map((seat) => {
                    const fullTarget = seatDestination(activeTicket.auditorium, [seat])
                    const isSelected = deliverySeat === fullTarget
                    return (
                      <button
                        key={seat}
                        type="button"
                        onClick={() => handleSelectSeatDestination(fullTarget)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                          isSelected
                            ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-sm shadow-amber-500/30'
                            : 'bg-zinc-800/80 text-zinc-300 border-zinc-700/80 hover:bg-zinc-700 hover:text-white'
                        }`}
                      >
                        Seat {seat}
                      </button>
                    )
                  })}

                <button
                  type="button"
                  onClick={() => handleSelectSeatDestination(PICKUP_COUNTER)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition ${
                    deliverySeat === PICKUP_COUNTER
                      ? 'bg-amber-500 text-black border-amber-400 font-bold shadow-sm shadow-amber-500/30'
                      : 'bg-zinc-800/80 text-zinc-300 border-zinc-700/80 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  VIP Counter
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center justify-between text-xs text-zinc-400 p-3 rounded-xl bg-zinc-900 border border-zinc-800">
            <span>You have no active tickets. Your order will wait at the pickup counter.</span>
            <Link href="/booking" className="text-amber-400 hover:underline font-semibold">
              Book Tickets First &rarr;
            </Link>
          </div>
        )}
      </div>

      {/* Genre Selector for AI Recommendations */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">AI Sensory Flavor Match</h3>
            <span className="text-xs text-zinc-500">• Select movie genre to recalculate culinary harmonies</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((g) => (
              <button
                key={g}
                onClick={() => setSelectedGenre(g)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                  selectedGenre === g
                    ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20 font-bold'
                    : 'bg-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* AI Combo Recommendation Card */}
        {combos.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">{combos[0].name}</h4>
                {combos[0].savings > 0 && (
                  <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                    Save ${combos[0].savings.toFixed(2)}
                  </span>
                )}
              </div>
              <button
                onClick={() => addComboToCart(combos[0])}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold hover:bg-amber-400 transition active:scale-95 shadow-md shadow-amber-500/20"
              >
                <Plus className="h-3.5 w-3.5" /> Add Curated Combo (${combos[0].comboPrice.toFixed(2)})
              </button>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{combos[0].aiRationale}</p>
          </div>
        )}
      </div>

      {/* Menu Categories & Dietary Filter Bar */}
      <div className="flex flex-col gap-3 border-b border-zinc-800 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white">Theatrical Menu</h3>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  selectedCategory === cat
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {categoryLabel(cat)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <span className="text-[11px] font-mono text-zinc-500">Dietary:</span>
          <div className="flex flex-wrap gap-1.5">
            {DIETARY_OPTIONS.map((diet) => (
              <button
                key={diet}
                onClick={() => setSelectedDietary(diet)}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition ${
                  selectedDietary === diet
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                }`}
              >
                {diet}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Menu Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredMenu.map((item) => {
          const dietaryList = item.dietary ?? []
          const pairingsList = item.genrePairings || []
          const isAvailable = item.inStock !== false

          return (
            <div
              key={item.id}
              className={`rounded-2xl border bg-zinc-900/60 p-5 flex flex-col justify-between transition space-y-4 ${
                isAvailable ? 'border-zinc-800 hover:border-zinc-700' : 'border-zinc-900 opacity-60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{item.icon}</span>
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        {item.name}
                        {!isAvailable && (
                          <span className="text-[9px] uppercase tracking-wider font-bold text-rose-400 bg-rose-950/60 border border-rose-800 px-1.5 py-0.2 rounded">
                            Sold Out
                          </span>
                        )}
                      </h4>
                      <span className="text-[11px] text-zinc-500 font-mono">{item.calories} Calories</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-400 font-mono bg-zinc-950 px-2.5 py-1 rounded-lg border border-zinc-800">
                    {formatCurrency(item.price)}
                  </span>
                </div>

                <p className="mt-3 text-xs text-zinc-400 leading-relaxed">{item.description}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {dietaryList.map((d, didx) => (
                    <span
                      key={didx}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-zinc-800 text-zinc-300"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
                <span className="text-[11px] text-zinc-500">
                  {pairingsList.length > 0 ? `Pairs with: ${pairingsList.slice(0, 2).join(', ')}` : 'Gourmet Selection'}
                </span>

                {!isAvailable ? (
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-500 bg-zinc-950 border border-zinc-800 cursor-not-allowed">
                    Sold Out
                  </span>
                ) : cart[item.id] ? (
                  <div className="flex items-center gap-2 bg-zinc-950 px-2 py-1 rounded-xl border border-zinc-800">
                    <button
                      aria-label={`Remove one ${item.name}`}
                      onClick={() => decrementCart(item.id)}
                      className="p-1 text-zinc-400 hover:text-white"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="text-xs font-bold text-white">{cart[item.id]}</span>
                    <button
                      aria-label={`Add one ${item.name}`}
                      onClick={() => addToCart(item)}
                      className="p-1 text-amber-400 hover:text-white"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => addToCart(item)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white bg-zinc-800 hover:bg-zinc-700 transition active:scale-95"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Checkout Drawer / Modal */}
      {isCheckoutOpen && (
        <Modal
          label="Your concessions order"
          onClose={() => setIsCheckoutOpen(false)}
          overlayClassName="bg-black/80 backdrop-blur-md"
          className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-zinc-900 border border-zinc-800 p-6 shadow-2xl space-y-6"
        >
            <button
              aria-label="Close"
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute top-4 right-4 rounded-full p-1 text-zinc-400 hover:bg-zinc-800"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-amber-400" />
              <h3 className="text-lg font-bold text-white">Your Concessions Order</h3>
            </div>

            {/* Cart Items List */}
            {cartItemCount > 0 ? (
              <div className="space-y-4">
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1 divide-y divide-zinc-800">
                  {Object.entries(cart).map(([itemId, qty]) => {
                    const item = menu.find((i) => i.id === itemId)
                    if (!item) return null
                    return (
                      <div key={itemId} className="flex justify-between items-center pt-2 text-xs">
                        <div>
                          <span className="font-bold text-white block">{item.name}</span>
                          <span className="text-zinc-500">${item.price.toFixed(2)} each</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            aria-label={`Remove one ${item.name}`}
                            onClick={() => decrementCart(itemId)}
                            className="p-1 text-zinc-400 hover:text-white bg-zinc-800 rounded"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-bold text-white w-4 text-center">{qty}</span>
                          <button
                            aria-label={`Add one ${item.name}`}
                            onClick={() => addToCart(item)}
                            className="p-1 text-amber-400 hover:text-white bg-zinc-800 rounded"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <span className="font-mono font-bold text-emerald-400 ml-2 w-14 text-right">
                            ${(item.price * qty).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {/* Delivery Seat Selector */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="delivery-seat" className="text-xs font-semibold text-zinc-300 block">
                      Theater Seat Delivery Destination:
                    </label>
                    <span className="text-[10px] text-amber-400 font-mono">In-Seat Service</span>
                  </div>

                  {/* Quick Seat Chips from active pass */}
                  {activeTicket && activeTicket.seats.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {activeTicket.seats.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeliverySeat(
                              seatDestination(activeTicket.auditorium, activeTicket.seats)
                            )
                          }
                          className={`text-[10px] px-2 py-0.5 rounded border transition ${
                            deliverySeat ===
                            seatDestination(activeTicket.auditorium, activeTicket.seats)
                              ? 'bg-amber-500 text-black border-amber-400 font-bold'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                          }`}
                        >
                          All ({activeTicket.seats.join(', ')})
                        </button>
                      )}
                      {activeTicket.seats.map((seat) => {
                        const fullTarget = seatDestination(activeTicket.auditorium, [seat])
                        const isSelected = deliverySeat === fullTarget
                        return (
                          <button
                            key={seat}
                            type="button"
                            onClick={() => setDeliverySeat(fullTarget)}
                            className={`text-[10px] px-2 py-0.5 rounded border transition ${
                              isSelected
                                ? 'bg-amber-500 text-black border-amber-400 font-bold'
                                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                            }`}
                          >
                            Seat {seat}
                          </button>
                        )
                      })}
                      <button
                        type="button"
                        onClick={() => setDeliverySeat(PICKUP_COUNTER)}
                        className={`text-[10px] px-2 py-0.5 rounded border transition ${
                          deliverySeat === PICKUP_COUNTER
                            ? 'bg-amber-500 text-black border-amber-400 font-bold'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white'
                        }`}
                      >
                        VIP Counter
                      </button>
                    </div>
                  )}

                  <input
                    type="text"
                    id="delivery-seat"
                    value={deliverySeat}
                    onChange={(e) => setDeliverySeat(e.target.value)}
                    placeholder="e.g. Auditorium 1, Seat B3"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                  <p className="text-[10px] text-zinc-500">
                    Artisanal treats delivered directly to your cup holder before previews end.
                  </p>
                </div>

                {/* Payment Method Selector */}
                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span className="font-semibold text-zinc-300">Payment Method:</span>
                    <span className="text-[11px] text-zinc-500 font-mono">Charged on confirm</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('WALLET')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-semibold border transition ${
                        paymentMethod === 'WALLET'
                          ? 'bg-amber-500/15 border-amber-500/80 text-amber-300 shadow-sm shadow-amber-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Wallet className="h-3.5 w-3.5 text-amber-400" />
                      <span>Wallet{walletBalance !== null && ` ($${walletBalance.toFixed(2)})`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CARD')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg font-semibold border transition ${
                        paymentMethod === 'CARD'
                          ? 'bg-purple-500/15 border-purple-500/80 text-purple-300 shadow-sm shadow-purple-500/20'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <CreditCard className="h-3.5 w-3.5 text-purple-400" />
                      <span>Card (Stripe)</span>
                    </button>
                  </div>
                  {paymentMethod === 'WALLET' && (
                    <p className="text-[10px] text-amber-400/90 flex items-center gap-1">
                      <Zap className="h-2.5 w-2.5" />
                      Debits stored CineCash balance with zero fees & instant kitchen dispatch.
                    </p>
                  )}
                </div>

                {/* Summary */}
                <div className="space-y-1 text-xs border-t border-zinc-800 pt-3 text-zinc-400">
                  <QuoteLines
                    quote={quote}
                    isQuoting={isQuoting}
                    error={quoteError}
                    onRetry={retryQuote}
                    totalLabel="Total"
                  />
                </div>

                <button
                  onClick={handlePlaceOrder}
                  disabled={!quote || isPlacingOrder}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 text-black font-bold text-xs hover:opacity-90 transition active:scale-95 shadow-lg shadow-amber-500/20"
                >
                  {isPlacingOrder ? 'Dispatching to Kitchen...' : `Confirm & Pay with ${paymentMethod === 'WALLET' ? 'Wallet' : 'Card'}${quote ? ` ($${quote.total.toFixed(2)})` : ''}`}
                </button>
              </div>
            ) : (
              <div className="py-8 text-center text-zinc-500 space-y-2">
                <ShoppingBag className="h-8 w-8 mx-auto text-zinc-600" />
                <p className="text-xs">Your tray is currently empty.</p>
              </div>
            )}
        </Modal>
      )}

      {isSplitModalOpen && activeOrder && currentUser && (
        <SplitBillModal
          name={`Gourmet F&B Order (${activeOrder.orderId})`}
          totalAmount={activeOrder.totalAmount}
          referenceType="CONCESSION_ORDER"
          referenceId={activeOrder.orderId}
          currentUserEmail={currentUser.email}
          onClose={() => setIsSplitModalOpen(false)}
        />
      )}

      {/* F&B Order History Modal */}
      {isOrderHistoryOpen && (
        <Modal
          label="Order history"
          onClose={() => setIsOrderHistoryOpen(false)}
          overlayClassName="bg-black/85 backdrop-blur-md animate-fade-in"
          className="relative w-full max-w-2xl rounded-3xl border border-amber-500/30 bg-[#121214] p-7 shadow-2xl space-y-6 max-h-[85vh] overflow-y-auto"
        >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600/20 text-amber-400 border border-amber-500/30">
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Gourmet F&B Order History</h3>
                  <p className="text-[11px] text-zinc-400">
                    All culinary orders placed to your auditorium seat or VIP express pickup
                  </p>
                </div>
              </div>
              <button
                aria-label="Close"
                onClick={() => setIsOrderHistoryOpen(false)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              {allOrders.length === 0 ? (
                <div className="text-center p-8 text-xs text-zinc-500">
                  No previous F&B orders recorded yet.
                </div>
              ) : (
                allOrders.map((ord) => {
                  const statusColors =
                    ord.status === 'DELIVERED'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : ord.status === 'PLATED' || ord.status === 'READY'
                      ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'

                  return (
                    <div
                      key={ord.orderId}
                      className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3 hover:border-zinc-700 transition"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold font-mono text-white text-xs">{ord.orderId}</span>
                          <span className="text-zinc-600">•</span>
                          <span className="text-xs text-zinc-300 font-semibold">{ord.deliverySeat}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider border ${statusColors}`}>
                            {ord.status}
                          </span>
                          <span className="font-mono font-bold text-white text-xs">
                            ${ord.totalAmount.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {/* Items */}
                      <div className="text-xs text-zinc-400">
                        {ord.items && ord.items.length > 0 ? (
                          <div className="flex flex-wrap gap-2">
                            {ord.items.map((it, idx) => (
                              <span
                                key={idx}
                                className="rounded-lg bg-zinc-900 border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300"
                              >
                                {it.name ?? it.id} x{it.quantity}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span>Gourmet Cinema Selection</span>
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-1 border-t border-zinc-800/60">
                        <span>{ord.createdAt ? new Date(ord.createdAt).toLocaleString() : 'Recent'}</span>
                        <button
                          onClick={() => {
                            setActiveOrderId(ord.orderId)
                            setIsOrderHistoryOpen(false)
                            showNotice(`Tracking order ${ord.orderId} in live monitor`)
                          }}
                          className="text-amber-400 hover:text-amber-300 font-semibold"
                        >
                          Track in Live Monitor →
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-zinc-800">
              <button
                onClick={() => setIsOrderHistoryOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition"
              >
                Close
              </button>
            </div>
        </Modal>
      )}
      </>
    )}

    {isSignInPromptOpen && (
      <SignInPromptModal
        title="Sign In to Order"
        description="The menu is open to all guests. Sign in to pay, follow your order, and have it delivered to your seat."
        redirect="/concessions"
        onClose={() => setIsSignInPromptOpen(false)}
      />
    )}

    {posReceipt && <PosReceiptModal {...posReceipt} onClose={() => setPosReceipt(null)} />}
    </div>
  )
}

function ReceiptLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-bold text-white text-sm pt-1' : ''}`}>
      <span>{label}</span>
      <span className={strong ? 'text-emerald-400' : ''}>{value}</span>
    </div>
  )
}

function PosReceiptModal({ order, quote, cashier, paymentType, cashTendered, onClose }: PosReceipt & { onClose: () => void }) {
  return (
    <Modal
      label={`Receipt for order ${order.orderId}`}
      onClose={onClose}
      overlayClassName="bg-black/80 backdrop-blur-md animate-fade-in"
      className="relative w-full max-w-sm rounded-2xl bg-zinc-950 border border-zinc-800 p-6 shadow-2xl space-y-4 text-xs font-mono"
    >
      <div className="text-center border-b border-dashed border-zinc-700 pb-3 space-y-1">
        <div className="flex items-center justify-center gap-1.5 text-base font-bold text-white">
          <UtensilsCrossed className="h-4 w-4 text-amber-400" />
          <span>CINEMIND GOURMET POS</span>
        </div>
        <p className="text-[10px] text-zinc-400">Cashier: {cashier}</p>
        <p className="text-[10px] text-zinc-500">{new Date(order.createdAt).toLocaleString()}</p>
      </div>

      <div className="border-b border-dashed border-zinc-700 pb-2 space-y-0.5 text-zinc-400">
        <ReceiptLine label="Order ID:" value={order.orderId} />
        <ReceiptLine label="Destination:" value={order.deliverySeat} />
      </div>

      <div className="space-y-1.5 py-1 border-b border-dashed border-zinc-700">
        {order.items.map((it) => (
          <ReceiptLine key={it.id} label={`${it.quantity}x ${it.name}`} value={`$${(it.price * it.quantity).toFixed(2)}`} />
        ))}
      </div>

      <div className="space-y-1 pt-1 border-b border-dashed border-zinc-700 pb-2 text-zinc-400">
        <ReceiptLine label="Subtotal" value={`$${quote.subtotal.toFixed(2)}`} />
        {quote.discount > 0 && <ReceiptLine label="Discount" value={`-$${quote.discount.toFixed(2)}`} />}
        <ReceiptLine label="Tax" value={`$${quote.tax.toFixed(2)}`} />
        <ReceiptLine label={`TOTAL PAID (${paymentType})`} value={`$${order.totalAmount.toFixed(2)}`} strong />
      </div>

      {paymentType === 'CASH' && (
        <div className="space-y-0.5 text-zinc-400 pb-2 border-b border-dashed border-zinc-700">
          <ReceiptLine label="Cash Tendered" value={`$${cashTendered.toFixed(2)}`} />
          <ReceiptLine label="Change Given" value={`$${(cashTendered - order.totalAmount).toFixed(2)}`} />
        </div>
      )}

      <div className="text-center pt-2 text-[10px] text-zinc-500">*** SENT TO KITCHEN DISPLAY ***</div>

      <button
        type="button"
        onClick={onClose}
        className="w-full py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold transition text-center"
      >
        New POS Sale
      </button>
    </Modal>
  )
}

export default function ConcessionsPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-zinc-500">Loading F&B Studio...</div>}>
      <ConcessionsContent />
    </Suspense>
  )
}
