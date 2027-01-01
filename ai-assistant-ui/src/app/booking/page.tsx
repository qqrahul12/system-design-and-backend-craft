'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
  Star,
  Sparkles,
  Ticket as TicketIcon,
  Info,
  CheckCircle2,
  ShieldCheck,
  Armchair,
  CreditCard,
  Search,
  X,
  SlidersHorizontal,
  Bot,
  Loader2,
  Compass,
  UtensilsCrossed,
  ArrowRight,
  QrCode,
  Play,
  Clock,
  Crown,
  Accessibility,
  Lock,
  Timer,
  AlertCircle,
  Calendar,
  RefreshCw,
  Users,
  Wallet,
  MapPin,
  Eye,
  Volume2,
  Tv,
  ChevronDown,
  ChevronUp,
  Sliders,
  Check,
  Unlock,
  ShieldAlert,
} from 'lucide-react'
import {
  ApiError,
  getErrorMessage,
  movieService,
  notifyAuthChanged,
  Permissions,
  rbacPolicyEngine,
  ticketService,
  walletService,
  type Auditorium,
  type CheckoutPaymentMethod,
  type CinemaVenue,
  type Movie,
  type Seat,
  type SeatLock,
  type Ticket,
} from '@/services'
import { AlertBanner, Toast, type ToastMessage } from '@/components/ui/AlertToast'
import { MovieDossierModal } from '@/components/booking/MovieDossierModal'
import { PromoCodePanel } from '@/components/booking/PromoCodePanel'
import { SeatButton } from '@/components/booking/SeatButton'
import { SignInPromptModal } from '@/components/booking/SignInPromptModal'
import { SplitBillModal } from '@/components/split/SplitBillModal'
import { useAuth } from '@/hooks/useAuth'
import { useCheckoutKey } from '@/hooks/useCheckoutKey'
import { usePromoCode } from '@/hooks/usePromoCode'
import { useRemoteConfig } from '@/hooks/useRemoteConfig'
import { useSeatInventory } from '@/hooks/useSeatInventory'
import { useSeatLock } from '@/hooks/useSeatLock'
import { useTicketQuote } from '@/hooks/useTicketQuote'
import { findMovieByKeywords, findMovieWithAi } from '@/lib/movieSearch'
import { firstUpcomingShowing, isSameScreening, screeningStart, type Screening } from '@/lib/screening'
import { getCenterLine, getSeatSightline } from '@/lib/seatSightline'
import { getScreeningDates, getSeatTierStyle, MOVIE_GENRES } from '@/config'

const AI_SEARCH_TIMEOUT_MS = 3500
const getShowtimes = (movie: Movie): string[] =>
  (movie.showtimes ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const playSound = (kind: 'click' | 'lock' | 'success') => {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    if (kind === 'click') {
      osc.frequency.setValueAtTime(400, ctx.currentTime)
      gain.gain.setValueAtTime(0.04, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.04)
    } else if (kind === 'lock') {
      osc.frequency.setValueAtTime(520, ctx.currentTime)
      osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.08)
      gain.gain.setValueAtTime(0.05, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.12)
    } else if (kind === 'success') {
      osc.frequency.setValueAtTime(440, ctx.currentTime)
      osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.08)
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.16)
      gain.gain.setValueAtTime(0.08, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.35)
    }
  } catch {
    // Sound is optional
  }
}

interface SmartExperienceRecommendation {
  venueId: string
  venueName: string
  shortName: string
  distance: string
  format: string
  auditorium: string
  headline: string
  reasoning: string
  tags: string[]
}

function getSmartExperienceRecommendation(movie: Movie, venues: CinemaVenue[]): SmartExperienceRecommendation | null {
  const isLargeFormatEpic =
    ['Sci-Fi', 'Action', 'Epic'].includes(movie.genre) ||
    /dune|avatar|mickey|oppenheimer|interstellar|blade runner|mad max|matrix/i.test(movie.title)

  const wantedFormat = isLargeFormatEpic ? 'IMAX' : 'Dolby'
  const hasFormat = (screen: Auditorium) => screen.format.includes(wantedFormat)
  const targetVenue = venues.find((v) => v.screens?.some(hasFormat)) ?? venues.find((v) => v.screens?.length)
  const targetScreen = targetVenue?.screens?.find(hasFormat) ?? targetVenue?.screens?.[0]
  if (!targetVenue || !targetScreen) return null

  const audName = targetScreen.name
  const formatName = targetScreen.format

  if (isLargeFormatEpic) {
    return {
      venueId: targetVenue.id,
      venueName: targetVenue.name,
      shortName: targetVenue.shortName,
      distance: targetVenue.distance ?? '',
      format: formatName,
      auditorium: audName,
      headline: `${formatName} • Optical & Acoustic Reference`,
      reasoning: `${movie.title} features epic visual sequences captured for giant aspect ratio. ${targetVenue.shortName}'s ${formatName} delivers reference imagery tuned to the center rows.`,
      tags: ['Expanded Aspect', 'Commercial Laser', 'Center Sweet Spot'],
    }
  }

  return {
    venueId: targetVenue.id,
    venueName: targetVenue.name,
    shortName: targetVenue.shortName,
    distance: targetVenue.distance ?? '',
    format: formatName,
    auditorium: audName,
    headline: `${formatName} • Intimate Acoustic Stage`,
    reasoning: `Intimate drama in ${movie.title} benefits from high contrast ratio, deep true blacks, and pin-drop acoustic clarity in the center seats.`,
    tags: ['True Contrast', 'Sub-bass Transducer Recliners', 'In-Seat Chef Dining'],
  }
}

export default function BookingPage() {
  const { isEnabled: isFeatureEnabled } = useRemoteConfig()
  const dynamicPricingEnabled = isFeatureEnabled('features.dynamic_pricing', true)
  const splitBillsEnabled = isFeatureEnabled('features.split_bills', true)

  const { user: currentUser, isAuthenticated } = useAuth()
  const isManager = rbacPolicyEngine.hasPermission(currentUser, Permissions.MANAGE_THEATRE)

  const [movies, setMovies] = useState<Movie[]>([])
  const [cinemaVenues, setCinemaVenues] = useState<CinemaVenue[]>([])
  const [catalogError, setCatalogError] = useState<string | null>(null)

  useEffect(() => {
    movieService
      .getMovies()
      .then(setMovies)
      .catch((err) => setCatalogError(getErrorMessage(err, 'The movie catalog could not be loaded')))
    movieService
      .getCinemas()
      .then(setCinemaVenues)
      .catch((err) => setCatalogError(getErrorMessage(err, 'The cinema venues could not be loaded')))
  }, [])

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('All')
  const [filterAiPicksOnly, setFilterAiPicksOnly] = useState(false)
  const [isAiSearching, setIsAiSearching] = useState(false)
  const [aiRecommendation, setAiRecommendation] = useState<{
    reasoning: string
    suggestedMovieTitle: string
  } | null>(null)

  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [liveBroadcastToast, setLiveBroadcastToast] = useState<string | null>(null)
  const [inspectingReviewMovie, setInspectingReviewMovie] = useState<Movie | null>(null)
  const [hoveredSeat, setHoveredSeat] = useState<string | null>(null)
  const [showAllVenues, setShowAllVenues] = useState(false)
  const [showAnglesOnSeats, setShowAnglesOnSeats] = useState(true)
  const [seatMapViewMode, setSeatMapViewMode] = useState<'CURVED' | 'GRID'>('CURVED')
  const [isSignInPromptOpen, setIsSignInPromptOpen] = useState(false)
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false)

  // Screening: one movie, on one date, at one time, in one format, at one cinema
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null)
  const screeningDates = useMemo(() => getScreeningDates(selectedMovie?.releaseDate), [selectedMovie])
  const [selectedDate, setSelectedDate] = useState(screeningDates[0].id)
  const [selectedShowtime, setSelectedShowtime] = useState('')
  const [chosenFormat, setSelectedFormat] = useState('')
  const [chosenCinemaId, setSelectedCinemaId] = useState('')
  const selectedCinema = cinemaVenues.find((c) => c.id === chosenCinemaId) ?? cinemaVenues[0]
  const selectedCinemaId = selectedCinema?.id ?? ''
  const formats = Array.from(new Set(selectedCinema?.screens?.map((s) => s.format)))
  const selectedFormat = formats.includes(chosenFormat) ? chosenFormat : formats[0] ?? ''
  const auditorium = selectedCinema?.screens?.find((s) => s.format === selectedFormat)?.name

  const movieTitle = selectedMovie?.title ?? ''
  const screening = useMemo<Screening | null>(
    () =>
      movieTitle && selectedShowtime && selectedCinemaId && selectedFormat
        ? {
            movieTitle,
            showDate: selectedDate,
            showTime: selectedShowtime,
            format: selectedFormat,
            cinemaId: selectedCinemaId,
          }
        : null,
    [movieTitle, selectedDate, selectedShowtime, selectedFormat, selectedCinemaId]
  )

  const [selectedSeats, setSelectedSeats] = useState<string[]>([])
  const [lockWarning, setLockWarning] = useState<string | null>(null)
  /** Seats to preselect once the map of the screening has arrived */
  const [wantedSeats, setWantedSeats] = useState<string[] | 'best' | null>(null)
  const [houseHolds, setHouseHolds] = useState<SeatLock[]>([])
  const [managerHouseReserveMode, setManagerHouseReserveMode] = useState(false)

  const inventory = useSeatInventory(screening, (event, seats) => {
    // The patron already sees their own seats as selected
    if (seats.every((s) => selectedSeats.includes(s))) return
    if (event.event === 'LOCK_ACQUIRED') {
      announce(`⚡ Guest hold acquired on seat ${seats.join(', ')}`)
      playSound('lock')
    } else if (event.event === 'TICKET_ISSUED') {
      announce(`🎟️ Seat ${seats.join(', ')} confirmed reserved`)
    }
  })
  const { occupied: occupiedSeats, locked: lockedSeats } = inventory

  const seatLock = useSeatLock(() => {
    setSelectedSeats([])
    setLockWarning('⏰ Your seat hold expired. The seats are back in the public booking pool.')
    setToast({
      type: 'warning',
      title: 'Seat Hold Expired',
      message: 'Your temporary seat hold expired and the seats were released. Please select your seats again.',
    })
    inventory.reload()
  })
  const { hold, release, getHeldSeats } = seatLock

  const promo = usePromoCode()
  const appliedCode = dynamicPricingEnabled ? promo.appliedCode : ''
  const { quote, error: quoteError, isQuoting, retry: retryQuote } = useTicketQuote(screening, selectedSeats, appliedCode)

  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('WALLET')
  const [walletBalance, setWalletBalance] = useState<number | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [issuedTicket, setIssuedTicket] = useState<Ticket | null>(null)
  const checkoutKey = useCheckoutKey(JSON.stringify({ screening, selectedSeats, appliedCode, paymentMethod }))

  useEffect(() => {
    setManagerHouseReserveMode(isManager)
  }, [isManager])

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

  const broadcastTimer = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => () => clearTimeout(broadcastTimer.current), [])
  const announce = (message: string) => {
    clearTimeout(broadcastTimer.current)
    setLiveBroadcastToast(message)
    broadcastTimer.current = setTimeout(() => setLiveBroadcastToast(null), 4000)
  }

  const smartRecommendation = useMemo(
    () => (selectedMovie ? getSmartExperienceRecommendation(selectedMovie, cinemaVenues) : null),
    [selectedMovie, cinemaVenues]
  )

  const seatRows = useMemo(() => {
    const rows = new Map<string, Seat[]>()
    inventory.seats.forEach((seat) => rows.set(seat.row, [...(rows.get(seat.row) ?? []), seat]))
    return Array.from(rows)
  }, [inventory.seats])
  const centerLine = getCenterLine(inventory.seats)
  const findSeat = (seatId?: string | null) => inventory.seats.find((s) => s.id === seatId)
  const activeSeat =
    findSeat(hoveredSeat) ?? findSeat(selectedSeats[0]) ?? findSeat(inventory.bestSeats[0]) ?? inventory.seats[0]
  const activeSightline = activeSeat && getSeatSightline(activeSeat, centerLine)
  const totalSeats = inventory.seats.length
  const halfWidth = Math.max(0.5, ...inventory.seats.map((s) => Math.abs(s.number - centerLine)))

  // Only the latest seat change may correct the selection when its hold is refused
  const seatChange = useRef(0)

  const changeSeats = async (next: string[]) => {
    const change = ++seatChange.current
    const dropped = selectedSeats.filter((s) => !next.includes(s))
    setSelectedSeats(next)
    setLockWarning(null)
    if (!screening || !isAuthenticated || managerHouseReserveMode) return
    try {
      if (next.length > 0) {
        await hold(screening, next)
        playSound('lock')
      } else {
        await release()
      }
      inventory.markReleased(dropped)
    } catch (err) {
      if (change !== seatChange.current) return
      setSelectedSeats(getHeldSeats())
      setToast({
        type: 'error',
        title: 'Seat Not Held',
        message: getErrorMessage(err, 'These seats could not be held. Please pick again.'),
      })
      inventory.reload()
    }
  }

  // A hold and a selection belong to one screening
  useEffect(() => {
    seatChange.current += 1
    setSelectedSeats([])
    void release()
  }, [screening, release])

  // Preselect suggested seats that are still free
  useEffect(() => {
    if (!wantedSeats || !inventory.isReady) return
    setWantedSeats(null)
    const wanted = wantedSeats === 'best' ? inventory.bestSeats : wantedSeats
    changeSeats(wanted.filter((s) => findSeat(s) && !occupiedSeats.includes(s) && !lockedSeats.includes(s)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per request, with the map it waited for
  }, [wantedSeats, inventory.isReady])

  // Seats picked as a guest are held as soon as the patron signs in
  useEffect(() => {
    if (isAuthenticated && selectedSeats.length > 0) changeSeats(selectedSeats)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to signing in only
  }, [isAuthenticated])

  const toggleSeat = (seatId: string) => {
    if (occupiedSeats.includes(seatId)) return
    const isSelected = selectedSeats.includes(seatId)
    if (!isSelected && lockedSeats.includes(seatId) && !managerHouseReserveMode) return
    playSound('click')
    changeSeats(isSelected ? selectedSeats.filter((s) => s !== seatId) : [...selectedSeats, seatId])
  }

  const handleExtendLock = async () => {
    if (!screening || selectedSeats.length === 0) return
    try {
      await hold(screening, selectedSeats)
      playSound('lock')
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Hold Not Renewed',
        message: getErrorMessage(err, 'The seat hold could not be renewed.'),
      })
    }
  }

  const handleApplyRecommendation = () => {
    if (!smartRecommendation) return
    setSelectedCinemaId(smartRecommendation.venueId)
    setSelectedFormat(smartRecommendation.format)
    setWantedSeats('best')
    setToast({
      type: 'success',
      title: 'AI Curator Applied',
      message: `Switched to ${smartRecommendation.venueName} • ${smartRecommendation.format}`,
    })
  }

  const handleSelectMovie = (movie: Movie, customShowtime?: string) => {
    setSelectedMovie(movie)
    setIssuedTicket(null)
    setLockWarning(null)
    // Opens the next showing from the chosen date on; one that has started can no longer be booked
    const showtimes = customShowtime ? [customShowtime] : getShowtimes(movie)
    const dates = getScreeningDates(movie.releaseDate).map((d) => d.id)
    const next = firstUpcomingShowing(dates.slice(Math.max(0, dates.indexOf(selectedDate))), showtimes)
    setSelectedDate(next?.showDate ?? dates[0])
    setSelectedShowtime(next?.showTime ?? showtimes[0] ?? '')

    const rec = getSmartExperienceRecommendation(movie, cinemaVenues)
    if (rec) {
      setSelectedCinemaId(rec.venueId)
      setSelectedFormat(rec.format)
    }
    setWantedSeats(movie.suggestedSeats ?? [])

    document.getElementById('seat-selector-section')?.scrollIntoView({ behavior: 'smooth' })
  }

  // House holds are separate from the patron hold: staff may keep several, and they outlive the page
  const handleManagerLockSeats = async () => {
    if (!screening || selectedSeats.length === 0) return
    setIsProcessing(true)
    try {
      const held = await ticketService.lockSeats({ ...screening, seats: selectedSeats })
      setHouseHolds((prev) => [...prev, held])
      setSelectedSeats([])
      inventory.reload()
      playSound('lock')
      setToast({
        type: 'success',
        title: 'House Reserve Engaged',
        message: `Held seats ${held.seats.join(', ')} until ${new Date(held.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
      })
    } catch (err) {
      setToast({
        type: 'error',
        title: 'House Hold Failed',
        message: getErrorMessage(err, 'The seats could not be held.'),
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const handleManagerReleaseSeats = async () => {
    const matching = houseHolds.filter(
      (h) => isSameScreening(h, screening) && h.seats.some((s) => selectedSeats.includes(s))
    )
    if (matching.length === 0) {
      setToast({
        type: 'warning',
        title: 'Nothing to Release',
        message: 'These seats were not held from this page. Use the Manager Console to release every hold.',
      })
      return
    }
    setIsProcessing(true)
    try {
      for (const held of matching) {
        await ticketService.unlockSeats(held.lockToken)
        setHouseHolds((prev) => prev.filter((h) => h.lockToken !== held.lockToken))
      }
      setSelectedSeats([])
      playSound('success')
      setToast({
        type: 'success',
        title: 'House Reserve Released',
        message: `Released seats ${matching.flatMap((h) => h.seats).join(', ')} to the public inventory.`,
      })
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Release Failed',
        message: getErrorMessage(err, 'The hold could not be released.'),
      })
    } finally {
      inventory.reload()
      setIsProcessing(false)
    }
  }

  const handleToggleManagerMode = async () => {
    await changeSeats([])
    setManagerHouseReserveMode((prev) => !prev)
  }

  const handleAiAgentSearch = async (e?: React.FormEvent, promptOverride?: string) => {
    e?.preventDefault()
    const query = (promptOverride ?? searchQuery).trim()
    if (!query || isAiSearching) return

    setIsAiSearching(true)
    setAiRecommendation(null)
    setSearchQuery(query)

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), AI_SEARCH_TIMEOUT_MS)
    try {
      const match = await findMovieWithAi(query, movies, controller.signal).catch(() => null)
      const result = match ?? findMovieByKeywords(query, movies)
      if (result) {
        setAiRecommendation({ suggestedMovieTitle: result.movie.title, reasoning: result.reason })
        handleSelectMovie(result.movie)
      } else {
        setToast({ type: 'info', title: 'No Match', message: `Nothing in the catalog matches "${query}".` })
      }
    } finally {
      clearTimeout(timeoutId)
      setIsAiSearching(false)
    }
  }

  const filteredMovies = useMemo(() => {
    const query = searchQuery.toLowerCase()
    return movies.filter(
      (movie) =>
        (movie.title.toLowerCase().includes(query) ||
          (movie.synopsis ?? '').toLowerCase().includes(query) ||
          movie.title === aiRecommendation?.suggestedMovieTitle) &&
        (selectedGenre === 'All' || movie.genre === selectedGenre) &&
        (!filterAiPicksOnly || movie.aiPick)
    )
  }, [movies, searchQuery, selectedGenre, filterAiPicksOnly, aiRecommendation])

  const handleCompleteBooking = async () => {
    if (!screening || !quote || selectedSeats.length === 0 || isProcessing) return
    if (!isAuthenticated) {
      setIsSignInPromptOpen(true)
      return
    }

    setIsProcessing(true)
    try {
      // One call charges and issues. The server sets the price.
      const ticket = await ticketService.issueTicket(
        {
          ...screening,
          ...(auditorium ? { auditorium } : {}),
          seats: selectedSeats,
          ...(appliedCode && quote.appliedPromos.length > 0 ? { promoCode: appliedCode } : {}),
          paymentMethod,
          ...(seatLock.lock ? { lockToken: seatLock.lock.lockToken } : {}),
        },
        checkoutKey.getKey()
      )
      checkoutKey.renew()
      seatLock.clear()
      seatChange.current += 1
      inventory.markSold(ticket.seats)
      setSelectedSeats([])
      promo.clear()
      setIssuedTicket(ticket)
      playSound('success')
      notifyAuthChanged()
      setToast({
        type: 'success',
        title: 'Ticket Issued',
        message: `Confirmed ${ticket.movieTitle} (${ticket.seats.join(', ')}) for $${ticket.totalPaid.toFixed(2)}.`,
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setIsSignInPromptOpen(true)
      if (err instanceof ApiError && err.status === 409) inventory.reload()
      setToast({
        type: 'error',
        title: 'Booking Failed',
        message: getErrorMessage(err, 'The tickets could not be booked. You can safely try again.'),
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const hasStarted = (time: string) => {
    const start = screeningStart(selectedDate, time)
    return start !== null && start <= new Date()
  }

  const renderSeat = (seat: Seat) => {
    const seatId = seat.id
    const isSelected = selectedSeats.includes(seatId)
    return (
      <SeatButton
        key={seatId}
        seat={seat}
        tier={inventory.tiers[seat.tier]}
        centerLine={centerLine}
        isSelected={isSelected}
        isOccupied={occupiedSeats.includes(seatId)}
        isLocked={lockedSeats.includes(seatId) && !isSelected}
        isAiPick={selectedMovie?.suggestedSeats?.includes(seatId) ?? false}
        canPickLocked={managerHouseReserveMode}
        isCurved={seatMapViewMode === 'CURVED'}
        showAngle={showAnglesOnSeats}
        onToggle={toggleSeat}
        onHover={setHoveredSeat}
      />
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Toast Notification */}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {catalogError && <AlertBanner type="error" title="Catalog Unavailable" message={catalogError} />}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <span>🎬 Smart Movie Booking</span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${
                inventory.isLive
                  ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                  : 'bg-zinc-900 text-zinc-400 border-zinc-700'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  inventory.isLive ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                }`}
              />
              {inventory.isLive ? 'Real-Time Sync Active' : 'Offline'}
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#888]">
            Browse theatrical titles, select sensory formats, and claim real-time distributed seat locks.
          </p>
        </div>
      </div>

      {/* Floating Live Broadcast Toast for Circuit Seat Activity */}
      {liveBroadcastToast && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-950/80 border border-purple-500/50 text-purple-200 text-xs font-mono animate-slide-up shadow-xl backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-purple-400 animate-ping" />
          <span>{liveBroadcastToast}</span>
        </div>
      )}

      {/* Unified Smart Search & AI Concierge Omnibar */}
      <div
        className="rounded-2xl border p-5 space-y-4 shadow-xl"
        style={{
          background: 'linear-gradient(145deg, #16112a 0%, #111113 100%)',
          borderColor: '#7c3aed44',
          boxShadow: '0 0 28px #7c3aed15',
        }}
      >
        {/* Top Header of Omnibar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30">
              <Sparkles className="h-4 w-4 text-purple-400" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5">
                Smart Catalog Search & AI Concierge
                <span className="rounded bg-purple-500/20 px-2 py-0.5 text-[10px] font-mono text-purple-300 border border-purple-500/30">
                  Unified Omnibar
                </span>
              </h2>
            </div>
          </div>
          <span className="text-[11px] text-zinc-400 font-mono">
            Instant Real-Time Filtering & Autonomous Agent Match
          </span>
        </div>

        {/* Single Unified Omnibar Form */}
        <form onSubmit={(e) => handleAiAgentSearch(e)} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-purple-400" />
            <input
              type="text"
              aria-label="Search movies"
              placeholder="Search by title, actor, genre, or ask AI (e.g. 'deep emotional sci-fi', 'mind-bending thriller')..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                if (aiRecommendation) setAiRecommendation(null)
              }}
              className="w-full rounded-xl pl-10 pr-9 py-3 text-sm text-white bg-[#0d0d0f] border border-zinc-800 focus:border-purple-500 outline-none transition placeholder:text-zinc-500 shadow-inner"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setAiRecommendation(null)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white p-1"
                aria-label="Clear search"
                title="Clear Search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={isAiSearching || !searchQuery.trim()}
              className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-indigo-600 hover:opacity-90 disabled:opacity-40 transition active:scale-95 shrink-0 shadow-lg shadow-purple-600/30"
            >
              {isAiSearching ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Agent Matching...</span>
                </>
              ) : (
                <>
                  <Bot className="h-4 w-4 text-purple-200" />
                  <span>Ask AI Concierge</span>
                </>
              )}
            </button>

            {/* AI Picks Only Toggle */}
            <button
              type="button"
              onClick={() => setFilterAiPicksOnly(!filterAiPicksOnly)}
              className={`flex items-center gap-1.5 px-3.5 py-3 rounded-xl text-xs font-semibold border transition shrink-0 ${
                filterAiPicksOnly
                  ? 'bg-purple-600/20 border-purple-500 text-purple-200 shadow-sm'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className={`h-3.5 w-3.5 ${filterAiPicksOnly ? 'text-purple-400' : 'text-zinc-500'}`} />
              AI Picks
            </button>
          </div>
        </form>

        {/* Quick Inspiration Prompts (1-Click) */}
        <div className="flex items-center gap-2 flex-wrap text-[11px] text-zinc-400 pt-0.5">
          <span className="text-zinc-500 font-mono text-[10px] uppercase tracking-wider flex items-center gap-1">
            <Sparkles className="h-3 w-3 text-purple-400" /> Ideas:
          </span>
          {[
            'Space & Wormhole',
            'Epic Desert Sci-Fi',
            'Dark Neo-Noir Detective',
            'Mind-Bending Dream Heist',
            'Cyberpunk Neo-Tokyo',
          ].map((promptText) => (
            <button
              key={promptText}
              type="button"
              onClick={() => handleAiAgentSearch(undefined, promptText)}
              className="px-2.5 py-1 rounded-lg bg-zinc-900/80 hover:bg-purple-950/60 border border-zinc-800 hover:border-purple-500/40 text-zinc-300 hover:text-purple-200 transition active:scale-95"
            >
              &ldquo;{promptText}&rdquo;
            </button>
          ))}
        </div>

        {/* AI Agent Recommendation Callout Banner */}
        {aiRecommendation && (
          <div className="rounded-xl p-3.5 text-xs bg-purple-950/40 border border-purple-500/40 text-purple-200 flex items-start justify-between gap-3 animate-slide-up">
            <div className="flex items-start gap-2.5">
              <Sparkles className="h-4 w-4 text-purple-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-white">
                  AI Concierge Match:{' '}
                  <span className="text-purple-300 underline font-black">
                    {aiRecommendation.suggestedMovieTitle || 'Custom Recommendation'}
                  </span>{' '}
                  <span className="text-[11px] text-emerald-400 font-normal">
                    — Selected & Scrolled to Seat Selection below!
                  </span>
                </p>
                <p className="text-zinc-300 leading-relaxed text-[11px]">{aiRecommendation.reasoning}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAiRecommendation(null)}
              className="text-zinc-400 hover:text-white p-1"
              aria-label="Dismiss recommendation"
              title="Dismiss recommendation"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Genre Filter Pills Row */}
        <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-zinc-800/80">
          <span className="text-xs text-zinc-500 flex items-center gap-1 mr-1 shrink-0">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Genres:
          </span>
          {MOVIE_GENRES.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => setSelectedGenre(genre)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition shrink-0 ${
                selectedGenre === genre
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                  : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      {/* Movie Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#666]">
            Showing Titles ({filteredMovies.length})
          </p>
          {(searchQuery || selectedGenre !== 'All' || filterAiPicksOnly) && (
            <button
              onClick={() => {
                setSearchQuery('')
                setSelectedGenre('All')
                setFilterAiPicksOnly(false)
              }}
              className="text-xs text-[#a78bfa] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>

        {filteredMovies.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMovies.map((movie) => {
              const isSelected = selectedMovie?.id === movie.id
              return (
                <div
                  key={movie.id}
                  className={`relative flex flex-col overflow-hidden rounded-xl border transition-all duration-200 hover:-translate-y-0.5 ${
                    isSelected
                      ? 'border-[#7c3aed] ring-2 ring-[#7c3aed]/40'
                      : 'border-[#2a2a2a] bg-[#1a1a1a]'
                  }`}
                  style={{ backgroundColor: isSelected ? '#181226' : '#1a1a1a' }}
                >
                  {movie.aiPick && (
                    <div
                      className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-full px-2 py-0.5"
                      style={{ backgroundColor: '#7c3aed', boxShadow: '0 0 12px #7c3aed88' }}
                    >
                      <Sparkles className="h-3 w-3 text-white" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-white">
                        AI Pick
                      </span>
                    </div>
                  )}

                  {/* Poster Header */}
                  <div className="relative h-36 overflow-hidden">
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt={movie.title}
                        className="h-full w-full object-cover opacity-80 transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-4xl"
                        style={{
                          background: movie.aiPick
                            ? 'linear-gradient(135deg, #1e1040 0%, #0f0f1a 100%)'
                            : 'linear-gradient(135deg, #1a1a2e 0%, #0f0f1a 100%)',
                        }}
                      >
                        🎬
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1a1a1a] via-[#1a1a1a]/50 to-transparent" />
                    <div className="absolute bottom-2.5 left-3 flex items-center gap-1.5">
                      <span className="rounded-md bg-black/70 backdrop-blur-md px-2 py-0.5 text-[10px] font-semibold text-zinc-300 border border-white/10">
                        {movie.auditorium?.split(' ')[0] ?? 'Cinema'}
                      </span>
                    </div>
                  </div>

                  {/* Details */}
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-semibold text-white leading-tight">{movie.title}</h3>
                        <p className="mt-0.5 text-[11px] text-zinc-400 font-mono">
                          {movie.releaseDate || movie.year} · {movie.duration}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-emerald-400 font-mono">
                        ${movie.price}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[#888] line-clamp-2">
                      {movie.synopsis}
                    </p>

                    {/* Live Critic Review Badges */}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-zinc-800/60">
                      {!!movie.rottenTomatoes && (
                        <span className="flex items-center gap-1 rounded-md bg-rose-950/60 border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300 shadow-sm" title="Rotten Tomatoes Tomatometer">
                          <span>🍅</span> {movie.rottenTomatoes}%
                        </span>
                      )}
                      {!!movie.metacritic && (
                        <span className="flex items-center gap-1 rounded-md bg-indigo-950/60 border border-indigo-500/30 px-2 py-0.5 text-[10px] font-bold text-indigo-300 shadow-sm" title="Metacritic Score">
                          <span className="font-mono text-[9px] bg-indigo-600 text-white rounded px-1">M</span> {movie.metacritic}
                        </span>
                      )}
                      {!!movie.imdbRating && (
                        <span className="flex items-center gap-1 rounded-md bg-amber-950/60 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-300 shadow-sm" title="IMDb Rating">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {movie.imdbRating}
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setInspectingReviewMovie(movie)
                        }}
                        className="ml-auto text-[10px] font-medium text-purple-400 hover:text-purple-300 hover:underline flex items-center gap-1 py-0.5"
                      >
                        <Info className="h-3 w-3" />
                        Reviews
                      </button>
                    </div>

                    {/* Interactive Showtimes on Card */}
                    <div className="pt-2 border-t border-zinc-800/60">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                          Showtimes
                        </span>
                        {movie.ageRating && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[9px] font-bold text-zinc-300 border border-zinc-700">
                            {movie.ageRating}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {getShowtimes(movie).map((time) => {
                          const isTimeSelected = isSelected && selectedShowtime === time
                          return (
                            <button
                              key={time}
                              onClick={(e) => {
                                e.stopPropagation()
                                handleSelectMovie(movie, time)
                              }}
                              className={`rounded-lg px-2 py-1 text-[11px] font-mono font-medium transition-all ${
                                isTimeSelected
                                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/40 ring-1 ring-purple-400'
                                  : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700 hover:text-white border border-zinc-700/60'
                              }`}
                            >
                              {time}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setInspectingReviewMovie(movie)
                        }}
                        className="flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-semibold text-zinc-300 bg-zinc-800 hover:bg-zinc-700 hover:text-white transition-all border border-zinc-700"
                        title="Watch trailer & read verified critic reviews"
                      >
                        <Play className="h-3 w-3 text-purple-400" />
                        Trailer & Intel
                      </button>

                      <button
                        onClick={() => handleSelectMovie(movie)}
                        className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all active:scale-95 ${
                          isSelected
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/30'
                            : 'bg-[#7c3aed] hover:bg-[#6d28d9] text-white shadow-lg shadow-purple-600/30'
                        }`}
                      >
                        <TicketIcon className="h-3.5 w-3.5" />
                        {isSelected ? 'Seats Active' : 'Book Seats'}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#222] p-12 text-center text-[#555] space-y-2">
            <Search className="h-8 w-8 mx-auto text-[#444]" />
            <p className="text-sm font-medium text-gray-400">No movies found matching &ldquo;{searchQuery}&rdquo;</p>
            <p className="text-xs text-[#666]">Try adjusting your search terms or genre filter.</p>
          </div>
        )}
      </div>

      {/* Interactive Seat Picker Section */}
      <div
        id="seat-selector-section"
        className="rounded-2xl border p-6 space-y-6"
        style={{
          backgroundColor: '#101014',
          borderColor: selectedMovie ? '#7c3aed55' : '#222',
          boxShadow: selectedMovie ? '0 0 30px rgba(124, 58, 237, 0.1)' : 'none',
        }}
      >
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Armchair className="h-5 w-5 text-[#a78bfa]" />
              {selectedMovie ? `Auditorium Seating Matrix: ${selectedMovie.title}` : 'Select a Movie to Choose Seats'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              {selectedMovie
                ? 'Pick your seats. They are held for you while you check out.'
                : 'Choose "Book Seats" on any movie above to enter the auditorium.'}
            </p>
          </div>

          {selectedMovie && (
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-emerald-500 shadow-sm shadow-emerald-500/50" />
                <span className="text-emerald-400 font-semibold">Your Pick</span>
              </div>
              {Object.entries(inventory.tiers).map(([id, tier]) => (
                <div key={id} className="flex items-center gap-1.5">
                  <span className={`h-3 w-3 rounded-sm border ${getSeatTierStyle(id).swatch}`} />
                  <span className={getSeatTierStyle(id).text}>{`${tier.name} (from $${tier.price.toFixed(2)})`}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-sm bg-zinc-900 border border-zinc-800 text-zinc-600 text-[9px] flex items-center justify-center">✕</span>
                <span className="text-zinc-500">Occupied</span>
              </div>

              {/* Configurable Seat Map & Angle Controls */}
              <div className="flex items-center gap-2 sm:ml-auto pt-1 sm:pt-0 sm:pl-3 sm:border-l sm:border-zinc-800">
                <button
                  onClick={() => setShowAnglesOnSeats(!showAnglesOnSeats)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition border ${
                    showAnglesOnSeats
                      ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/40 shadow-sm'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
                  }`}
                  title="Toggle displaying off-axis viewing angles on each seat badge"
                >
                  <Eye className="h-3 w-3" />
                  <span>{showAnglesOnSeats ? 'Angles On' : 'Angles Off'}</span>
                </button>

                <button
                  onClick={() => setSeatMapViewMode(seatMapViewMode === 'CURVED' ? 'GRID' : 'CURVED')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition border ${
                    seatMapViewMode === 'CURVED'
                      ? 'bg-purple-500/10 text-purple-300 border-purple-500/40 shadow-sm'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
                  }`}
                  title="Toggle between physical curved theater arc and flat grid view"
                >
                  <Compass className="h-3 w-3" />
                  <span>{seatMapViewMode === 'CURVED' ? 'Curved Arc' : 'Flat Grid'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {selectedMovie ? (
          <div className="space-y-6">
            {/* AI Experience Curator & Cinema Venue Recommendation Card */}
            {smartRecommendation && (
              <div className="relative overflow-hidden rounded-2xl border border-purple-500/30 bg-gradient-to-r from-purple-950/40 via-zinc-900 to-zinc-950 p-4 sm:p-5 shadow-xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-purple-600 to-indigo-600 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                        <Sparkles className="h-3 w-3" />
                        AI Screen & Venue Curator
                      </span>
                      <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-400">
                        Recommended for this title
                      </span>
                      <span className="rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700 px-2 py-0.5 text-[10px] flex items-center gap-1">
                        <MapPin className="h-2.5 w-2.5 text-zinc-400" />
                        {smartRecommendation.venueName} ({smartRecommendation.distance})
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                        <span>{smartRecommendation.headline}</span>
                      </h4>
                      <p className="text-xs text-zinc-300 mt-1 leading-relaxed max-w-3xl">
                        {smartRecommendation.reasoning}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      {smartRecommendation.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-purple-950/60 border border-purple-500/30 px-2 py-0.5 text-[10px] font-medium text-purple-300"
                        >
                          ✦ {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
                    <button
                      onClick={handleApplyRecommendation}
                      className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 hover:from-purple-500 to-indigo-600 hover:to-indigo-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-purple-600/30 transition-all active:scale-95"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Select Best Free Seats</span>
                    </button>

                    <button
                      onClick={() => setShowAllVenues(!showAllVenues)}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-zinc-300 hover:text-white px-3 py-2 text-xs font-medium border border-zinc-700/80 transition-all"
                    >
                      <Compass className="h-3.5 w-3.5 text-purple-400" />
                      <span>{showAllVenues ? 'Hide Venues & Screens' : `Compare Venues & Screens (${cinemaVenues.length} Locations)`}</span>
                      {showAllVenues ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  </div>
                </div>

                {/* Venues & Screens Browser Drawer */}
                {showAllVenues && (
                  <div className="mt-4 pt-4 border-t border-zinc-800/80 space-y-3 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-amber-400" />
                        Explore CineMind Circuit Venues & Auditoriums
                      </span>
                      <span className="text-[10px] text-zinc-500 font-mono">
                        Instant 1-Click Screen Transfer
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {cinemaVenues.map((venue) => {
                        const isVenueActive = selectedCinemaId === venue.id
                        return (
                          <div
                            key={venue.id}
                            className={`rounded-xl p-3 transition-all border ${
                              isVenueActive
                                ? 'bg-purple-950/20 border-purple-500/60 shadow-md ring-1 ring-purple-500/40'
                                : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                                  <span>{venue.name}</span>
                                  {smartRecommendation && venue.id === smartRecommendation.venueId && (
                                    <span className="text-[9px] bg-purple-500/20 text-purple-300 px-1.5 py-0.2 rounded border border-purple-500/40">
                                      AI Pick
                                    </span>
                                  )}
                                </h5>
                                <p className="text-[10px] text-zinc-400 flex items-center gap-1 mt-0.5">
                                  <MapPin className="h-2.5 w-2.5 text-zinc-500" />
                                  {venue.neighborhood} • {venue.distance}
                                </p>
                              </div>
                              {isVenueActive && (
                                <span className="h-4 w-4 rounded-full bg-emerald-500 text-black flex items-center justify-center text-[10px] font-bold">
                                  ✓
                                </span>
                              )}
                            </div>

                            {/* Screen options for this venue */}
                            <div className="mt-2.5 space-y-1.5">
                              {(venue.screens || []).map((screen) => {
                                const isScreenActive = isVenueActive && selectedFormat === screen.format
                                return (
                                  <button
                                    key={screen.id}
                                    onClick={() => {
                                      setSelectedCinemaId(venue.id)
                                      setSelectedFormat(screen.format)
                                      playSound('click')
                                    }}
                                    className={`w-full text-left p-1.5 rounded-lg text-[11px] transition-all flex items-center justify-between border ${
                                      isScreenActive
                                        ? 'bg-purple-600/30 border-purple-500 text-purple-200 font-semibold'
                                        : 'bg-zinc-800/40 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800'
                                    }`}
                                  >
                                    <div>
                                      <div className="font-semibold">{screen.name}</div>
                                      <div className="text-[9px] text-zinc-500 font-mono">{screen.perk || screen.soundSystem}</div>
                                    </div>
                                    <span className="font-mono text-[10px] text-zinc-400">
                                      {screen.format}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Theatrical Date, Venue, Format & Showtime Bar */}
            <div className="space-y-4 p-4 rounded-xl bg-zinc-900/80 border border-zinc-800">
              {/* Screening Date & Venue Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Calendar className="h-3 w-3" />
                    Screening Date
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {screeningDates.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => {
                          setSelectedDate(d.id)
                          playSound('click')
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 ${
                          selectedDate === d.id
                            ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20 ring-1 ring-amber-400 font-bold'
                            : 'bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700/80'
                        }`}
                      >
                        <span className="text-[10px] uppercase opacity-75">{d.dayName}</span>
                        <span className="font-mono">{d.date}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Selected Venue Badge & Switcher */}
                <div className="space-y-1.5 shrink-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                    <MapPin className="h-3 w-3" />
                    Selected Cinema Venue
                  </div>
                  <button
                    onClick={() => setShowAllVenues(!showAllVenues)}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-zinc-200 transition"
                  >
                    <span>{selectedCinema ? `${selectedCinema.shortName} (${selectedCinema.distance ?? ''})` : 'Choose a venue'}</span>
                    <ChevronDown className="h-3 w-3 text-zinc-400" />
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-zinc-800/80">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3" />
                    Auditorium Experience & Projection Format
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {formats.map((fmt) => (
                      <button
                        key={fmt}
                        onClick={() => {
                          setSelectedFormat(fmt)
                          playSound('click')
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                          selectedFormat === fmt
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 ring-1 ring-purple-400'
                            : 'bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700'
                        }`}
                      >
                        <span>{fmt}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                    <Clock className="h-3 w-3" />
                    Auditorium Showtime
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {getShowtimes(selectedMovie).map((time) => (
                      <button
                        key={time}
                        disabled={hasStarted(time)}
                        title={hasStarted(time) ? 'This showing has already started' : undefined}
                        onClick={() => {
                          setSelectedShowtime(time)
                          playSound('click')
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                          selectedShowtime === time
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400'
                            : 'bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-700'
                        }`}
                      >
                        {time}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Distributed Real-Time Seat Lock Banner */}
            {seatLock.lock && seatLock.secondsRemaining > 0 && (
              <div className="rounded-xl border border-purple-500/40 bg-gradient-to-r from-purple-950/40 via-zinc-900 to-zinc-950 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 animate-fade-in shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-lg bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
                    <Lock className="h-4 w-4 text-purple-400 animate-pulse" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        Distributed Seat Lock Active
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Seats <span className="font-mono text-purple-300 font-bold">{selectedSeats.join(', ')}</span> are held in real-time across all box office terminals.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-2 bg-zinc-950 px-3 py-1.5 rounded-lg border border-purple-500/30">
                    <Timer className="h-4 w-4 text-emerald-400" />
                    <span className="text-xs text-zinc-400 font-medium">Expires In:</span>
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      {Math.floor(seatLock.secondsRemaining / 60)
                        .toString()
                        .padStart(2, '0')}
                      :{(seatLock.secondsRemaining % 60).toString().padStart(2, '0')}
                    </span>
                  </div>
                  <button
                    onClick={handleExtendLock}
                    disabled={seatLock.isLocking}
                    className="flex items-center gap-1 text-[11px] font-semibold text-purple-300 hover:text-white bg-purple-950/60 hover:bg-purple-900 border border-purple-500/40 px-2.5 py-1.5 rounded-lg transition"
                    title="Renew your seat hold"
                  >
                    <RefreshCw className={`h-3 w-3 ${seatLock.isLocking ? 'animate-spin' : ''}`} />
                    Renew
                  </button>
                </div>
              </div>
            )}

            {/* Lock Expiry Warning Alert */}
            {lockWarning && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-3.5 flex items-center gap-3 text-amber-300 text-xs">
                <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>{lockWarning}</span>
              </div>
            )}

            {/* Manager House Reserve & Seating Control Panel (MANAGE_THEATRE Permission) */}
            {isManager && (
              <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-r from-indigo-950/40 via-zinc-900 to-zinc-950 p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <span>Cinema Manager House Reserve & Inventory Control</span>
                        <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded font-mono">
                          Staff Override
                        </span>
                      </h3>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Hold blocks of seats for the house, and release the holds you placed.
                      </p>
                    </div>
                  </div>

                  {/* Mode Toggle Button */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleToggleManagerMode}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                        managerHouseReserveMode
                          ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30'
                          : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:text-white'
                      }`}
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>{managerHouseReserveMode ? 'House Reserve Mode ON' : 'Patron Booking Mode'}</span>
                    </button>
                  </div>
                </div>

                {managerHouseReserveMode && (
                  <div className="space-y-4 animate-fade-in">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">Total Capacity</span>
                        <span className="text-base font-bold text-white font-mono mt-0.5 block">{totalSeats} Seats</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">Available</span>
                        <span className="text-base font-bold text-emerald-400 font-mono mt-0.5 block">
                          {Math.max(0, totalSeats - occupiedSeats.length - lockedSeats.length)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">Held</span>
                        <span className="text-base font-bold text-amber-400 font-mono mt-0.5 block">
                          {lockedSeats.length}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">Sold / Admitted</span>
                        <span className="text-base font-bold text-purple-400 font-mono mt-0.5 block">
                          {occupiedSeats.length}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-zinc-900/80 border border-zinc-800 col-span-2 sm:col-span-1">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-wider block font-semibold">Occupancy</span>
                        <span className="text-base font-bold text-teal-400 font-mono mt-0.5 block">
                          {totalSeats > 0 ? Math.round((occupiedSeats.length / totalSeats) * 100) : 0}%
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950/70 border border-zinc-800">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] text-indigo-300 font-mono">
                          Selected ({selectedSeats.length}): {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleManagerLockSeats}
                          disabled={isProcessing || selectedSeats.length === 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition shadow-sm"
                        >
                          <Lock className="h-3 w-3" />
                          <span>Lock House Hold</span>
                        </button>
                        <button
                          onClick={handleManagerReleaseSeats}
                          disabled={isProcessing || selectedSeats.length === 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white disabled:opacity-40 transition border border-zinc-700"
                        >
                          <Unlock className="h-3 w-3" />
                          <span>Release Hold</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {inventory.error && (
              <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 flex items-center gap-3 text-rose-300 text-xs">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="flex-1">{inventory.error}</span>
                <button type="button" onClick={inventory.reload} className="font-semibold underline">
                  Retry
                </button>
              </div>
            )}

            {/* Realistic Curved Theatrical Screen Arc */}
            <div className="relative w-full text-center space-y-2 py-2">
              <div className="relative mx-auto w-4/5 max-w-xl">
                <div
                  className="h-2 w-full rounded-t-full bg-gradient-to-r from-purple-500/20 via-purple-400 to-purple-500/20 shadow-lg shadow-purple-500/30"
                  style={{
                    boxShadow: '0 0 25px rgba(168, 85, 247, 0.5)',
                  }}
                />
                <div
                  className="h-10 w-full"
                  style={{
                    background:
                      'radial-gradient(ellipse at 50% 0%, rgba(168,85,247,0.18) 0%, transparent 70%)',
                  }}
                />

                {/* Dynamic Screen Sightline Ray to Active Seat */}
                {activeSightline && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    <svg className="h-full w-full opacity-70 transition-all duration-300">
                      <line
                        x1="50%"
                        y1="2"
                        x2={`${50 + ((activeSeat.number - centerLine) / halfWidth) * 38}%`}
                        y2="100%"
                        stroke="rgba(6, 182, 212, 0.75)"
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                        className="animate-pulse"
                      />
                    </svg>
                  </div>
                )}
              </div>
              <p className="text-[10px] uppercase font-bold tracking-[0.25em] text-zinc-500">
                ⚡ CINEMA SCREEN{selectedCinema && ` • ${selectedCinema.shortName.toUpperCase()}`}
              </p>
            </div>

            {/* Spatial Sightline & Viewing Angle HUD Bar */}
            {activeSightline && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3.5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800/60 pb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                    Seat {activeSightline.seatId}
                  </span>
                  <span className="text-xs font-semibold text-zinc-300">
                    {inventory.tiers[activeSeat.tier]?.name}
                  </span>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    {hoveredSeat ? '(Live Sightline & Angle HUD)' : selectedSeats.includes(activeSightline.seatId) ? '(Selected Seat Sightline)' : '(Master Sweet Spot Reference • Hover any seat)'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono font-bold">
                  <span className="text-zinc-400">Experience Rating:</span>
                  <span className="text-emerald-400 text-sm bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    {activeSightline.overallExperienceScore}%
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {/* Horizontal Off-Axis */}
                <div className="rounded-lg bg-zinc-900/80 p-2.5 border border-zinc-800/80">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                    <Eye className="h-3 w-3 text-cyan-400" />
                    Viewing Angle
                  </div>
                  <div className="font-mono text-sm font-bold text-white mt-1">
                    {activeSightline.horizontalAngle}° <span className="text-[10px] font-normal text-zinc-400">off-center</span>
                  </div>
                  <div className="text-[10px] text-cyan-300/80 truncate mt-0.5">{activeSightline.horizontalDescription}</div>
                </div>

                {/* Vertical Neck Tilt */}
                <div className="rounded-lg bg-zinc-900/80 p-2.5 border border-zinc-800/80">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                    <Sliders className="h-3 w-3 text-amber-400" />
                    Vertical Neck Tilt
                  </div>
                  <div className="font-mono text-sm font-bold text-white mt-1">
                    {activeSightline.verticalTilt}° <span className="text-[10px] font-normal text-zinc-400">elevation</span>
                  </div>
                  <div className="text-[10px] text-amber-300/80 truncate mt-0.5">{activeSightline.verticalDescription}</div>
                </div>

                {/* SMPTE FOV */}
                <div className="rounded-lg bg-zinc-900/80 p-2.5 border border-zinc-800/80">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                    <Tv className="h-3 w-3 text-purple-400" />
                    Field of View (FOV)
                  </div>
                  <div className="font-mono text-sm font-bold text-white mt-1">
                    {activeSightline.fieldOfView}° <span className="text-[10px] font-normal text-zinc-400">SMPTE</span>
                  </div>
                  <div className="text-[10px] text-purple-300/80 truncate mt-0.5">{activeSightline.fovDescription}</div>
                </div>

                {/* Dolby Atmos Sweet Spot */}
                <div className="rounded-lg bg-zinc-900/80 p-2.5 border border-zinc-800/80">
                  <div className="text-[10px] uppercase font-bold text-zinc-400 flex items-center gap-1.5">
                    <Volume2 className="h-3 w-3 text-emerald-400" />
                    Dolby Atmos Sweet Spot
                  </div>
                  <div className="font-mono text-sm font-bold text-white mt-1">
                    {activeSightline.acousticScore}% <span className="text-[10px] font-normal text-zinc-400">spatial</span>
                  </div>
                  <div className="text-[10px] text-emerald-300/80 truncate mt-0.5">{activeSightline.acousticDescription}</div>
                </div>
              </div>
            </div>
            )}

            {/* Realistic Seating Layout with Center Aisle */}
            <fieldset
              disabled={!inventory.isReady || isProcessing}
              aria-label="Seats"
              className="flex flex-col items-center gap-3.5 py-2 disabled:opacity-50"
            >
              {seatRows.map(([row, seats]) => (
                <div key={row} className="flex items-center gap-2 sm:gap-3">
                  {/* Left row label */}
                  <span className="w-5 text-center text-xs font-mono font-bold text-zinc-500">
                    {row}
                  </span>

                  {/* Left of the aisle */}
                  <div className="flex gap-2 sm:gap-2.5">
                    {seats.filter((seat) => seat.number <= centerLine).map(renderSeat)}
                  </div>

                  {/* Center Aisle Walkway */}
                  <div className="w-8 sm:w-12 text-center flex flex-col items-center justify-center">
                    <span className="text-[9px] font-mono tracking-widest text-zinc-600 uppercase select-none">
                      Aisle
                    </span>
                  </div>

                  {/* Right of the aisle */}
                  <div className="flex gap-2 sm:gap-2.5">
                    {seats.filter((seat) => seat.number > centerLine).map(renderSeat)}
                  </div>

                  {/* Right row label */}
                  <span className="w-5 text-center text-xs font-mono font-bold text-zinc-500">
                    {row}
                  </span>
                </div>
              ))}
            </fieldset>

            {/* Itemized Dynamic Booking & Checkout Bar */}
            <div className="pt-4 border-t border-zinc-800 flex items-center justify-between flex-wrap gap-4 bg-zinc-950/60 p-4 rounded-xl">
              <div className="space-y-1">
                <p className="text-xs text-zinc-400 font-medium">Selected Seats:</p>
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedSeats.length > 0 ? (
                    selectedSeats.map((seatId) => {
                      const tier = findSeat(seatId)?.tier ?? ''
                      return (
                        <span
                          key={seatId}
                          className={`font-mono text-xs px-2 py-0.5 rounded border font-bold ${getSeatTierStyle(tier).badge}`}
                        >
                          {seatId} ({inventory.tiers[tier]?.shortName})
                        </span>
                      )
                    })
                  ) : (
                    <span className="text-xs text-zinc-600 font-mono italic">No seats selected</span>
                  )}
                </div>
              </div>

              {/* Itemized price breakdown & Payment Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {/* Fintech Wallet or Card Toggle */}
                <div className="flex rounded-xl bg-zinc-900 p-1 border border-zinc-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('WALLET')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition ${
                      paymentMethod === 'WALLET'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>CineCash{walletBalance !== null && ` ($${walletBalance.toFixed(2)})`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CARD')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition ${
                      paymentMethod === 'CARD'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Card</span>
                  </button>
                </div>

                {quoteError && (
                  <div role="alert" className="text-xs text-rose-300">
                    {quoteError}{' '}
                    <button type="button" onClick={retryQuote} className="font-semibold underline">
                      Retry
                    </button>
                  </div>
                )}
                {isQuoting && <span className="text-xs text-zinc-500">Getting the price...</span>}
                {quote && (
                  <div className="text-right space-y-1">
                    <div className="text-[11px] text-zinc-400">
                      {quote.items
                        .map((it) => `${it.count}x ${inventory.tiers[it.tier]?.shortName ?? it.name} ($${it.unitPrice.toFixed(2)})`)
                        .join(' + ')}
                    </div>
                    <div className="flex items-baseline justify-end gap-2">
                      <span className="text-xs text-zinc-400">Total:</span>
                      {quote.discount > 0 && (
                        <span className="text-xs font-mono text-zinc-500 line-through">${quote.subtotal.toFixed(2)}</span>
                      )}
                      <span className="text-xl font-mono font-black text-emerald-400">${quote.total.toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleCompleteBooking}
                disabled={isProcessing || seatLock.isLocking || !quote}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 transition-all shadow-lg shadow-emerald-600/30 active:scale-95 shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Booking your seats...
                  </>
                ) : (
                  <>
                    {paymentMethod === 'WALLET' ? (
                      <Wallet className="h-4 w-4" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Pay with {paymentMethod === 'WALLET' ? 'Wallet' : 'Card'}
                    {quote && ` ($${quote.total.toFixed(2)})`}
                  </>
                )}
              </button>
            </div>
            {dynamicPricingEnabled && selectedSeats.length > 0 && (
              <div className="mt-3">
                <PromoCodePanel
                  activePromos={promo.activePromos}
                  promoCodeInput={promo.input}
                  onPromoCodeChange={promo.setInput}
                  appliedCode={appliedCode}
                  quote={quote}
                  isQuoting={isQuoting}
                  disabled={isProcessing}
                  onApply={promo.apply}
                  onClear={promo.clear}
                />
              </div>
            )}
          </div>
        ) : (
          <div className="py-12 text-center text-zinc-500 space-y-2">
            <TicketIcon className="h-8 w-8 mx-auto text-zinc-600" />
            <p className="text-sm">Click &ldquo;Book Seats&rdquo; on any movie above to choose your seats.</p>
          </div>
        )}

        {/* Confirmation Modal / Real End-to-End Card */}
        {issuedTicket && (
          <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/40 via-zinc-900 to-zinc-950 p-6 space-y-5 text-emerald-300 animate-slide-up shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-500/20 pb-4">
              <div className="flex items-center gap-2.5 font-bold text-emerald-400 text-lg">
                <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                <span>Admission Confirmed • ${issuedTicket.totalPaid.toFixed(2)} Paid</span>
              </div>
              <span className="font-mono text-xs text-emerald-300 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                Ticket ID: {issuedTicket.ticketId}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-950/60 p-4 rounded-xl border border-zinc-800 text-xs">
              <div>
                <span className="text-zinc-500 uppercase font-semibold block text-[10px]">Movie</span>
                <span className="text-white font-bold text-sm">{issuedTicket.movieTitle}</span>
              </div>
              <div>
                <span className="text-zinc-500 uppercase font-semibold block text-[10px]">Auditorium & Showtime</span>
                <span className="text-zinc-200 font-semibold">{issuedTicket.auditorium} • {issuedTicket.showDate} {issuedTicket.showTime}</span>
              </div>
              <div>
                <span className="text-zinc-500 uppercase font-semibold block text-[10px]">Seats Reserved</span>
                <span className="text-purple-400 font-bold text-sm">{issuedTicket.seats.join(', ')}</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={`/tickets?id=${issuedTicket.ticketId}`}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-purple-600/30 hover:bg-purple-500 transition active:scale-95"
              >
                <TicketIcon className="h-4 w-4" />
                Open in Pass Wallet & Gate Scanner
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href={`/concessions?movie=${encodeURIComponent(issuedTicket.movieTitle)}&seats=${issuedTicket.seats.join(',')}&auditorium=${encodeURIComponent(issuedTicket.auditorium)}`}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition active:scale-95"
              >
                <UtensilsCrossed className="h-4 w-4 text-amber-400" />
                Order Gourmet F&B ({issuedTicket.seats.length > 1 ? `Seats ${issuedTicket.seats.join(', ')}` : `Seat ${issuedTicket.seats[0]}`})
              </Link>

              {splitBillsEnabled && (
                <button
                  type="button"
                  onClick={() => setIsSplitModalOpen(true)}
                  className="flex items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-5 py-3 text-xs font-bold text-indigo-300 hover:bg-indigo-500/20 transition active:scale-95"
                >
                  <Users className="h-4 w-4 text-indigo-400" />
                  Split Bill with Squad (SplitMoney)
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {inspectingReviewMovie && (
        <MovieDossierModal
          movie={inspectingReviewMovie}
          onSelect={(showtime) => handleSelectMovie(inspectingReviewMovie, showtime)}
          onClose={() => setInspectingReviewMovie(null)}
        />
      )}

      {isSplitModalOpen && issuedTicket && currentUser && (
        <SplitBillModal
          name={`${issuedTicket.movieTitle} Passes (${issuedTicket.seats.join(', ')})`}
          totalAmount={issuedTicket.totalPaid}
          referenceType="MOVIE_TICKET"
          referenceId={issuedTicket.ticketId}
          currentUserEmail={currentUser.email}
          onClose={() => setIsSplitModalOpen(false)}
        />
      )}

      {isSignInPromptOpen && (
        <SignInPromptModal
          title="Sign In to Confirm Reservation"
          description="Movie discovery, showtimes, and seat maps are open to all guests. Sign in to hold seats, pay, and keep your tickets in your account."
          redirect="/booking"
          onClose={() => setIsSignInPromptOpen(false)}
        >
          <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between text-xs">
            <div>
              <p className="font-bold text-white truncate max-w-[220px]">{selectedMovie?.title}</p>
              <p className="text-[11px] font-mono text-zinc-400">
                {selectedSeats.join(', ')} • {selectedShowtime}
              </p>
            </div>
            {quote && <span className="text-sm font-mono font-black text-emerald-400">${quote.total.toFixed(2)}</span>}
          </div>
        </SignInPromptModal>
      )}
    </div>
  )
}
