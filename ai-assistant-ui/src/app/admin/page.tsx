'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import {
  TrendingUp,
  DollarSign,
  Ticket,
  Film,
  Sparkles,
  Plus,
  Search,
  Trash2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  UtensilsCrossed,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  Calendar,
  X,
  Bot,
  Copy,
  Check,
  Lightbulb,
  ShieldCheck,
  Lock,
  UserCheck,
  Crown,
} from 'lucide-react'
import {
  adminService,
  getErrorMessage,
  hydrateRemoteConfig,
  movieService,
  openLiveStream,
  ORDER_EVENTS_PATH,
  Permissions,
  rbacPolicyEngine,
  remoteConfigService,
  SEAT_EVENTS_PATH,
  type AdminAnalytics,
  type Auditorium,
  type BriefingHighlight,
  type CircuitBreakerStatus,
  type ConcessionOrder,
  type ExecutiveBriefingResponse,
  type Movie,
  type SeatEvent,
  type SystemConfigDetail,
} from '@/services'
import { AlertBanner, Toast, type ToastMessage } from '@/components/ui/AlertToast'
import { Modal } from '@/components/ui/Modal'
import { RbacAccessShield } from '@/components/ui/RbacAccessShield'
import { AdminPromosTab } from '@/components/admin/AdminPromosTab'
import { useAuth } from '@/hooks/useAuth'
import { youTubeEmbedUrl } from '@/lib/youtube'

interface ExecutiveBriefing {
  title: string
  circuitStatus?: string | null
  aiConfidence?: string | null
  generatedAt?: string
  highlights: BriefingHighlight[]
  strategicTakeaway: string
  rawText?: string
}

const usd = (value: number | null | undefined) =>
  value == null
    ? '—'
    : `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Change against the previous period. Renders nothing when there is not enough history. */
function TrendBadge({ changePct }: { changePct: number | null | undefined }) {
  if (changePct == null) return null
  const isUp = changePct >= 0
  const Icon = isUp ? ArrowUpRight : ArrowDownRight
  return (
    <span className={`text-xs font-semibold flex items-center ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
      <Icon className="h-3 w-3" /> {isUp ? '+' : ''}
      {changePct}%
    </span>
  )
}

function parseBriefingPayload(data: ExecutiveBriefingResponse): ExecutiveBriefing {
  if (data.highlights && data.highlights.length > 0) {
    return {
      title: data.title ?? 'CineMind Executive Operations Briefing',
      circuitStatus: data.circuitStatus,
      aiConfidence: data.aiConfidence,
      generatedAt: data.generatedAt,
      highlights: data.highlights,
      strategicTakeaway: data.strategicTakeaway ?? '',
      rawText: data.briefing ?? '',
    }
  }

  const rawText = data.briefing ?? ''
  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean)

  let title = 'CineMind Executive Operations Briefing'
  const highlights: BriefingHighlight[] = []
  let strategicTakeaway = ''

  for (const line of lines) {
    if (line.startsWith('###')) {
      title = line.replace(/^###\s*[📊\s]*/, '').trim()
    } else if (line.startsWith('- **') || line.startsWith('* **')) {
      const match = line.match(/^[-*]\s*\*\*(.*?)\*\*:\s*(.*)/)
      if (match) {
        const headline = match[1].trim()
        const fullDetail = match[2].trim()
        const metricMatch = fullDetail.match(/\*\*(.*?)\*\*/)
        const metric = metricMatch ? metricMatch[1] : ''
        const cleanDetail = fullDetail.replace(/\*\*/g, '').replace(/\*/g, '')
        const isAction =
          headline.toLowerCase().includes('capacity') ||
          headline.toLowerCase().includes('constraint') ||
          headline.toLowerCase().includes('yield')

        highlights.push({
          category: headline.toLowerCase().includes('topline')
            ? 'Topline Revenue'
            : headline.toLowerCase().includes('f&b') || headline.toLowerCase().includes('gourmet')
            ? 'Sensory F&B Studio'
            : 'Yield & Operations',
          headline,
          metric,
          badge: isAction ? 'Action Required' : undefined,
          detail: cleanDetail,
          trend: isAction ? 'action' : 'positive',
        })
      }
    } else if (line.startsWith('>') || line.toLowerCase().includes('strategic takeaway')) {
      strategicTakeaway = line
        .replace(/^>\s*/, '')
        .replace(/\*\*Strategic Takeaway\*\*:\s*/i, '')
        .replace(/\*\*/g, '')
        .trim()
    }
  }

  if (!strategicTakeaway) {
    strategicTakeaway = lines.length > 0 ? lines[lines.length - 1] : ''
  }

  return {
    title,
    circuitStatus: data.circuitStatus,
    aiConfidence: data.aiConfidence,
    generatedAt: data.generatedAt,
    highlights,
    strategicTakeaway,
    rawText,
  }
}

const playChime = () => {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.setValueAtTime(659.25, ctx.currentTime)
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.08)
    gain.gain.setValueAtTime(0.04, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.2)
  } catch {
    // Sound is optional
  }
}

export default function AdminPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'catalog' | 'trends' | 'predictions' | 'config' | 'promos'>('overview')
  const [movies, setMovies] = useState<Movie[]>([])
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null)
  const [remoteConfigs, setRemoteConfigs] = useState<SystemConfigDetail[]>([])
  const [isLoadingConfigs, setIsLoadingConfigs] = useState(false)
  const [editingConfigKey, setEditingConfigKey] = useState<string | null>(null)
  const [editingConfigVal, setEditingConfigVal] = useState<string>('')
  const [isUpdatingConfig, setIsUpdatingConfig] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedGenre, setSelectedGenre] = useState('ALL')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isDrafting, setIsDrafting] = useState(false)
  const [briefing, setBriefing] = useState<ExecutiveBriefing | null>(null)
  const [isBriefingLoading, setIsBriefingLoading] = useState(false)
  const [isRegeneratingRecs, setIsRegeneratingRecs] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [copiedMemo, setCopiedMemo] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const { user: currentUser, isLoading: isLoadingAuth } = useAuth()
  const [circuitBreakerData, setCircuitBreakerData] = useState<CircuitBreakerStatus | null>(null)
  const [isTogglingCircuitFailure, setIsTogglingCircuitFailure] = useState(false)
  const [liveTelemetryConnected, setLiveTelemetryConnected] = useState<boolean>(false)
  const [liveEvents, setLiveEvents] = useState<Array<{ id: string; time: string; text: string }>>([])

  // Add Movie Form state
  const [circuitAuditoriums, setCircuitAuditoriums] = useState<Auditorium[]>([])
  const [newTitle, setNewTitle] = useState('')
  const [newGenre, setNewGenre] = useState('Sci-Fi')
  const [newReleaseDate, setNewReleaseDate] = useState('')
  const [newDuration, setNewDuration] = useState('2h 20m')
  const [newPrice, setNewPrice] = useState(17.5)
  const [newAuditorium, setNewAuditorium] = useState('')
  const [newShowtimes, setNewShowtimes] = useState('1:00 PM, 4:30 PM, 8:00 PM')
  const [newSynopsis, setNewSynopsis] = useState('')
  const [newPosterUrl, setNewPosterUrl] = useState('https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600&auto=format&fit=crop')
  const [newTrailerUrl, setNewTrailerUrl] = useState('')
  const [newDirector, setNewDirector] = useState('')
  const [newCast, setNewCast] = useState('')
  const [newAgeRating, setNewAgeRating] = useState('PG-13')

  // Stable identity: the promotions tab loads its data from an effect that depends on this
  const showNotice = useCallback(
    (msg: string, type: 'success' | 'error' | 'warning' | 'info' = 'success', title?: string) => {
      setToast({
        type,
        title: title || (type === 'success' ? 'Operation Completed' : type === 'error' ? 'Operation Failed' : type === 'warning' ? 'Attention' : 'Notice'),
        message: msg,
      })
    },
    []
  )

  const isAuthorized = rbacPolicyEngine.hasAnyPermission(currentUser, [
    Permissions.ADMIN_ACCESS,
    Permissions.VIEW_BOX_OFFICE,
  ])

  const fetchAnalytics = useCallback(async () => {
    setAnalytics(await adminService.getAnalytics())
  }, [])

  const fetchCircuitBreakerStatus = useCallback(async () => {
    setCircuitBreakerData(await adminService.getCircuitBreakerStatus())
  }, [])

  const fetchData = useCallback(async () => {
    setIsLoading(true)
    const results = await Promise.allSettled([
      movieService.getMovies().then(setMovies),
      fetchAnalytics(),
      movieService.getAuditoriums().then((list) => {
        setCircuitAuditoriums(list)
        setNewAuditorium((prev) => prev || (list[0]?.name ?? ''))
      }),
      fetchCircuitBreakerStatus(),
    ])
    // Whatever failed keeps its last known data
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
    setLoadError(failed ? getErrorMessage(failed.reason, 'Some studio data could not be loaded') : null)
    setIsLoading(false)
  }, [fetchAnalytics, fetchCircuitBreakerStatus])

  const refreshCircuitBreaker = () =>
    fetchCircuitBreakerStatus().catch((err) =>
      showNotice(getErrorMessage(err, 'The circuit breaker status could not be loaded'), 'error')
    )

  const handleToggleCircuitFailure = async () => {
    setIsTogglingCircuitFailure(true)
    try {
      await adminService.toggleStripeFailure()
      await fetchCircuitBreakerStatus()
    } catch (err) {
      showNotice(getErrorMessage(err, 'The failure simulation could not be changed'), 'error')
    } finally {
      setIsTogglingCircuitFailure(false)
    }
  }

  const analyticsTimer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => {
    if (!isAuthorized) return
    fetchData()

    // Totals come from the server, so an event only triggers a refresh. Bursts share one request.
    const refreshSoon = () => {
      clearTimeout(analyticsTimer.current)
      analyticsTimer.current = setTimeout(() => fetchAnalytics().catch(() => {}), 1500)
    }
    const addEvent = (text: string) =>
      setLiveEvents((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          text,
        },
        ...prev.slice(0, 7),
      ])

    const seatSource = openLiveStream(SEAT_EVENTS_PATH)
    seatSource.onopen = () => setLiveTelemetryConnected(true)
    seatSource.onerror = () => setLiveTelemetryConnected(false)
    seatSource.onresume = refreshSoon
    seatSource.addEventListener('seat-update', (e: MessageEvent) => {
      try {
        const payload = JSON.parse(e.data) as SeatEvent
        const seats = payload.seats?.length ?? 0
        const title = payload.movieTitle || 'a screening'
        if (payload.event === 'TICKET_ISSUED') {
          addEvent(`🎟️ Admissions: ${seats} seat(s) sold for "${title}"`)
          playChime()
          refreshSoon()
        } else if (payload.event === 'LOCK_ACQUIRED') {
          addEvent(`⚡ Live Demand Hold: ${seats} seat(s) held in "${title}"`)
        }
      } catch {
        // Ignore a malformed event
      }
    })

    const orderSource = openLiveStream(ORDER_EVENTS_PATH)
    orderSource.addEventListener('order-update', (e: MessageEvent) => {
      try {
        const order = JSON.parse(e.data) as ConcessionOrder
        addEvent(`🍿 Concessions: Order ${order.orderId} status "${order.status}" for seat ${order.deliverySeat}`)
        refreshSoon()
      } catch {
        // Ignore a malformed event
      }
    })

    return () => {
      clearTimeout(analyticsTimer.current)
      seatSource.close()
      orderSource.close()
      setLiveTelemetryConnected(false)
    }
  }, [isAuthorized, fetchData, fetchAnalytics])

  const handleAiDraft = async () => {
    if (!newTitle.trim()) {
      showNotice('Please enter a movie title first before generating AI metadata!', 'warning', 'Movie Title Required')
      return
    }
    setIsDrafting(true)
    try {
      const drafted = await movieService.aiDraft(newTitle, newGenre)
      if (drafted) {
        setNewGenre(drafted.genre || newGenre)
        setNewDuration(drafted.duration || newDuration)
        setNewPrice(drafted.price || newPrice)
        setNewSynopsis(drafted.synopsis || '')
        setNewAuditorium(drafted.auditorium || newAuditorium)
        setNewShowtimes(drafted.showtimes || newShowtimes)
        if (drafted.trailerUrl) setNewTrailerUrl(drafted.trailerUrl)
        if (drafted.director) setNewDirector(drafted.director)
        if (drafted.cast) setNewCast(drafted.cast)
        if (drafted.ageRating) setNewAgeRating(drafted.ageRating)
        showNotice(`AI draft generated for "${newTitle}"!`, 'success', 'Draft Ready')
      }
    } catch (err: unknown) {
      showNotice(getErrorMessage(err, 'The AI drafting service is unavailable'), 'error', 'AI Drafting Error')
    } finally {
      setIsDrafting(false)
    }
  }

  const handleCreateMovie = async (e: React.FormEvent) => {
    e.preventDefault()
    const trailerUrl = youTubeEmbedUrl(newTrailerUrl)
    if (newTrailerUrl.trim() && !trailerUrl) {
      showNotice('The trailer must be a YouTube link.', 'warning', 'Check the Trailer')
      return
    }
    const payload = {
      title: newTitle,
      genre: newGenre,
      year: Number(newReleaseDate.slice(0, 4)),
      releaseDate: newReleaseDate,
      duration: newDuration,
      price: Number(newPrice),
      aiPick: false,
      synopsis: newSynopsis,
      suggestedSeats: [],
      auditorium: newAuditorium,
      status: 'NOW_SHOWING',
      showtimes: newShowtimes,
      posterUrl: newPosterUrl,
      trailerUrl: trailerUrl ?? undefined,
      director: newDirector.trim() || undefined,
      cast: newCast.trim() || undefined,
      ageRating: newAgeRating,
    }

    try {
      const created = await movieService.createMovie(payload)
      setMovies((prev) => [...prev, created])
      setIsAddModalOpen(false)
      resetForm()
      showNotice(`🎬 Movie "${created.title}" successfully added to catalog!`)
    } catch (err) {
      // The form stays open with everything that was typed
      showNotice(getErrorMessage(err, 'The movie could not be added'), 'error')
    }
  }

  const handleDeleteMovie = async (id: number, title: string) => {
    if (!confirm(`Are you sure you want to remove "${title}" from the theatrical catalog?`)) {
      return
    }
    try {
      await movieService.deleteMovie(id)
      setMovies((prev) => prev.filter((m) => m.id !== id))
      showNotice(`🗑️ Movie "${title}" removed from catalog.`)
    } catch (err) {
      showNotice(getErrorMessage(err, `"${title}" could not be removed`), 'error')
    }
  }

  const handleGenerateBriefing = async () => {
    setIsBriefingLoading(true)
    try {
      setBriefing(parseBriefingPayload(await adminService.generateBriefing()))
    } catch (err) {
      showNotice(getErrorMessage(err, 'The briefing could not be generated'), 'error')
    } finally {
      setIsBriefingLoading(false)
    }
  }

  const handleGenerateAiRecommendations = async () => {
    setIsRegeneratingRecs(true)
    try {
      const recs = await adminService.generateRecommendations()
      setAnalytics((prev) => (prev ? { ...prev, aiRecommendations: recs } : prev))
      showNotice(`The yield agent returned ${recs.length} directive${recs.length === 1 ? '' : 's'}.`, 'success', 'Directives Generated')
    } catch (err) {
      showNotice(getErrorMessage(err, 'The directives could not be generated'), 'error')
    } finally {
      setIsRegeneratingRecs(false)
    }
  }

  const fetchDetailedConfigs = async () => {
    setIsLoadingConfigs(true)
    try {
      setRemoteConfigs(await remoteConfigService.getDetailedConfigs())
    } catch (err) {
      showNotice(getErrorMessage(err, 'The configuration could not be loaded'), 'error')
    } finally {
      setIsLoadingConfigs(false)
    }
  }

  const handleUpdateConfig = async (key: string, value: string) => {
    setIsUpdatingConfig(true)
    try {
      const updated = await remoteConfigService.updateConfig(key, value)
      setRemoteConfigs((prev) => prev.map((c) => (c.configKey === key ? updated : c)))
      setEditingConfigKey(null)
      await hydrateRemoteConfig()
      showNotice(`⚙️ Config "${key}" updated.`, 'success', 'Remote Config Updated')
    } catch (err) {
      showNotice(getErrorMessage(err, `"${key}" could not be updated`), 'error', 'Update Failed')
    } finally {
      setIsUpdatingConfig(false)
    }
  }

  const handleToggleBooleanConfig = async (key: string, currentValue: string) => {
    const nextVal = currentValue === 'true' ? 'false' : 'true'
    await handleUpdateConfig(key, nextVal)
  }

  const handleCopyBriefing = () => {
    if (!briefing) return
    const text = `${briefing.title}\n${briefing.circuitStatus ? `Status: ${briefing.circuitStatus}\n` : ''}\n` +
      briefing.highlights.map((h) => `• [${h.category}] ${h.headline}: ${h.metric}\n  ${h.detail}`).join('\n\n') +
      `\n\nStrategic Takeaway:\n${briefing.strategicTakeaway}`
    navigator.clipboard?.writeText(text)
    setCopiedMemo(true)
    showNotice('📋 Executive memo copied to clipboard!')
    setTimeout(() => setCopiedMemo(false), 3000)
  }

  const resetForm = () => {
    setNewTitle('')
    setNewGenre('Sci-Fi')
    setNewReleaseDate('')
    setNewDuration('2h 20m')
    setNewPrice(17.5)
    setNewSynopsis('')
    setNewAuditorium(circuitAuditoriums[0]?.name ?? '')
    setNewShowtimes('1:00 PM, 4:30 PM, 8:00 PM')
    setNewTrailerUrl('')
    setNewDirector('')
    setNewCast('')
    setNewAgeRating('PG-13')
  }

  const trailerPreview = youTubeEmbedUrl(newTrailerUrl)

  const filteredMovies = movies.filter((m) => {
    const matchesSearch =
      m.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.genre.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesGenre = selectedGenre === 'ALL' || m.genre.toLowerCase() === selectedGenre.toLowerCase() || m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
    return matchesSearch && matchesGenre
  })

  if (isLoadingAuth) {
    return <div className="p-12 text-center text-zinc-500">Loading Executive Studio...</div>
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-3xl py-12 px-4 space-y-6">
        {/* Toast Notification */}
        {toast && <Toast {...toast} onClose={() => setToast(null)} />}

        <RbacAccessShield
          title="Executive & Administrative Clearance Required"
          requiredPermissions={[Permissions.ADMIN_ACCESS, Permissions.VIEW_BOX_OFFICE]}
          currentUser={currentUser}
          description="Access to Circuit Executive Operations, Yield Multipliers, APM Telemetry, and Circuit Analytics requires ADMIN_ACCESS or VIEW_BOX_OFFICE permissions."
        />
      </div>
    )
  }

  return (
    <div className="space-y-8 pb-16">
      {/* Toast Notification */}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {/* Verified Executive Session Banner */}
      {rbacPolicyEngine.hasPermission(currentUser, Permissions.ADMIN_ACCESS) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 rounded-2xl border border-purple-500/30 bg-purple-950/20 text-xs">
          <div className="flex items-center gap-2 text-purple-300 font-semibold">
            <ShieldCheck className="h-4 w-4 text-purple-400" />
            <span>Verified Executive Session: <strong>{currentUser?.fullName || currentUser?.name || 'Circuit Executive'}</strong> ({currentUser?.membershipTier || currentUser?.roleDisplayName || 'Executive Operations'})</span>
          </div>
          <span className="font-mono text-[11px] text-zinc-400 bg-zinc-900/80 px-2 py-0.5 rounded border border-zinc-800 self-start sm:self-auto">
            PBAC: {currentUser?.roleDisplayName || 'EXECUTIVE_CLEARANCE'}
          </span>
        </div>
      )}

      {loadError && <AlertBanner type="error" title="Executive Studio" message={loadError} />}

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              CineMind Executive Studio
            </h1>
            <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-purple-400">
              Operations & AI Intel
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Real-time box office analytics, dynamic yield predictions, live movie catalog control, and real-world market intelligence.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleGenerateBriefing}
            disabled={isBriefingLoading}
            className="flex items-center gap-2 rounded-xl border border-purple-500/40 bg-purple-600/20 px-4 py-2.5 text-xs font-semibold text-purple-300 transition-all hover:bg-purple-600/30 hover:border-purple-400"
          >
            <Sparkles className="h-4 w-4 text-purple-400" />
            {isBriefingLoading ? 'Generating Memo...' : 'Executive Briefing AI'}
          </button>

          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-purple-600/30 transition-all hover:opacity-90 active:scale-95"
          >
            <Plus className="h-4 w-4" />
            Add Theatrical Movie
          </button>
        </div>
      </div>

      {/* Executive Briefing Dashboard Card if generated */}
      {briefing && (
        <div className="relative rounded-2xl border border-purple-500/30 bg-gradient-to-br from-purple-950/40 via-zinc-950/70 to-indigo-950/30 p-6 backdrop-blur-xl shadow-2xl animate-fade-in">
          {/* Top Bar with Title, Status & Actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-purple-500/20 pb-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/20 border border-purple-500/40 text-purple-400">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-white tracking-tight">{briefing.title}</h3>
                  {briefing.circuitStatus && (
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                      {briefing.circuitStatus}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {[
                    'AI Operational Memo',
                    briefing.aiConfidence && `AI Confidence ${briefing.aiConfidence}`,
                    briefing.generatedAt,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyBriefing}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors"
                title="Copy formatted memo"
              >
                {copiedMemo ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedMemo ? 'Copied' : 'Copy Memo'}</span>
              </button>
              <button
                onClick={() => setBriefing(null)}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors"
                aria-label="Dismiss memo"
                title="Dismiss Memo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Highlights 3-column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
            {briefing.highlights.map((h, i) => (
              <div
                key={i}
                className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-4 transition-all hover:border-purple-500/30 hover:bg-zinc-900/90"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-400">
                    {h.category}
                  </span>
                  {h.badge && (
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        h.trend === 'action'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      }`}
                    >
                      {h.badge}
                    </span>
                  )}
                </div>
                <h4 className="text-sm font-bold text-white mb-1">{h.headline}</h4>
                <div className="text-base font-extrabold text-purple-200 mb-2">{h.metric}</div>
                <p className="text-xs text-zinc-300 leading-relaxed">{h.detail}</p>
              </div>
            ))}
          </div>

          {/* Strategic Takeaway Luxury Callout */}
          {briefing.strategicTakeaway && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-950/20 via-amber-900/10 to-transparent p-4">
              <div className="rounded-lg bg-amber-500/20 border border-amber-500/40 p-2 text-amber-400 shrink-0">
                <Lightbulb className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Strategic Executive Takeaway
                </div>
                <p className="text-sm font-medium text-amber-100/90 mt-1 leading-relaxed">
                  {briefing.strategicTakeaway}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Live Circuit Telemetry Strip */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3 shadow-xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white uppercase tracking-wider">
                  Real-Time Admissions & Circuit Telemetry
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                    liveTelemetryConnected
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                      : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      liveTelemetryConnected ? 'bg-emerald-400 animate-ping' : 'bg-zinc-500'
                    }`}
                  />
                  {liveTelemetryConnected ? 'Live' : 'Offline'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-mono">
                Circuit Occupancy: {analytics?.kpis?.circuitOccupancyRate != null ? `${analytics.kpis.circuitOccupancyRate.toFixed(1)}%` : '—'} • Topline: {analytics?.kpis?.totalGrossRevenue != null ? `$${analytics.kpis.totalGrossRevenue.toLocaleString()}` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Live Event Ticker */}
        <div className="flex items-center gap-2 overflow-x-auto py-1 text-xs">
          <span className="text-[10px] uppercase font-bold text-zinc-500 font-mono shrink-0">Live Feed:</span>
          {liveEvents.length === 0 && <span className="text-zinc-500 text-[11px]">Waiting for activity</span>}
          {liveEvents.slice(0, 3).map((ev) => (
            <div
              key={ev.id}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 font-mono text-[11px] shrink-0 animate-slide-up"
            >
              <span className="text-zinc-500 text-[10px]">[{ev.time}]</span>
              <span>{ev.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'overview'
              ? 'border-purple-500 text-purple-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          Box Office & KPIs
        </button>

        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'catalog'
              ? 'border-purple-500 text-purple-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <Film className="h-4 w-4" />
          Movie Studio & Catalog ({movies.length})
        </button>

        <button
          onClick={() => setActiveTab('trends')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'trends'
              ? 'border-purple-500 text-purple-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <Layers className="h-4 w-4" />
          Real-World Trends & Intel
        </button>

        <button
          onClick={() => setActiveTab('predictions')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'predictions'
              ? 'border-purple-500 text-purple-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <Zap className="h-4 w-4 text-amber-400" />
          Predictive AI Engine ({analytics?.aiRecommendations?.length ?? 0})
        </button>

        <button
          onClick={() => {
            setActiveTab('config')
            fetchDetailedConfigs()
          }}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'config'
              ? 'border-emerald-500 text-emerald-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <Sliders className="h-4 w-4 text-emerald-400" />
          Remote Config Bridge
        </button>

        <button
          onClick={() => setActiveTab('promos')}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-semibold transition-colors ${
            activeTab === 'promos'
              ? 'border-purple-500 text-purple-400'
              : 'border-transparent text-zinc-400 hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4 text-purple-400" />
          AST Promotions
        </button>
      </div>

      {/* Tab 1: Overview & KPIs */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Authentic Database Ledger Verification Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 text-xs">
            <div className="flex items-center gap-2 text-zinc-300">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-semibold text-white">Authentic Database Ledger Integration:</span>
              <span className="text-zinc-400">Box office revenue, admissions, and F&B attach rate are calculated dynamically from CineMind DB transaction tables.</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span>Catalog: {analytics?.kpis.totalCatalogCount ?? movies.length} Movies</span>
              <span>•</span>
              <span>Now Showing: {analytics?.kpis.nowShowingCount ?? movies.filter(m => m.status === 'NOW_SHOWING').length}</span>
            </div>
          </div>

          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Gross Box Office</span>
                <DollarSign className="h-5 w-5 text-emerald-400" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {usd(analytics?.kpis?.totalGrossRevenue)}
                </span>
                <TrendBadge changePct={analytics?.kpis?.grossChangePct} />
              </div>
              <p className="mt-1 text-xs text-zinc-500">Trailing 7-day circuit revenue</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Tickets Issued</span>
                <Ticket className="h-5 w-5 text-indigo-400" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {analytics?.kpis?.totalTicketsSold?.toLocaleString() ?? '—'}
                </span>
                <TrendBadge changePct={analytics?.kpis?.ticketsChangePct} />
              </div>
              <p className="mt-1 text-xs text-zinc-500">Avg ticket price: {usd(analytics?.kpis?.avgTicketPrice)}</p>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Circuit Occupancy</span>
                <TrendingUp className="h-5 w-5 text-amber-400" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {analytics?.kpis?.circuitOccupancyRate ?? '—'}%
                </span>
                <span className="text-xs font-semibold text-amber-400">Capacity Rate</span>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400"
                  style={{ width: `${Math.min(100, analytics?.kpis?.circuitOccupancyRate ?? 0)}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between text-zinc-400">
                <span className="text-xs font-semibold uppercase tracking-wider">Gourmet F&B Attach</span>
                <UtensilsCrossed className="h-5 w-5 text-purple-400" />
              </div>
              <div className="mt-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-white">
                  {usd(analytics?.kpis?.concessionsRevenue)}
                </span>
                <span className="text-xs font-semibold text-purple-400">
                  {analytics?.kpis?.fnbAttachRate ?? '—'}% attach
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">Concessions sales from database</p>
            </div>
          </div>

          {/* Daily Revenue Timeline Bar Visualization */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">Daily Revenue Velocity</h3>
                <p className="text-xs text-zinc-400">Comparing Box Office admissions vs. Sensory Concessions revenue</p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="h-3 w-3 rounded bg-purple-500" />
                  <span className="text-zinc-300">Ticket Box Office</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-3 w-3 rounded bg-amber-500" />
                  <span className="text-zinc-300">F&B Concessions</span>
                </div>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-7 gap-4 items-end h-56 pt-6 border-b border-zinc-800">
              {(() => {
                const daily = analytics?.dailyRevenue ?? []
                const maxVal = Math.max(100, ...daily.map((b) => (b.revenue || 0) + (b.concessions || 0)))
                if (daily.length === 0) {
                  return (
                    <div className="col-span-7 flex h-full items-center justify-center text-xs text-zinc-500">
                      No daily revenue timeline records yet in database
                    </div>
                  )
                }
                return daily.map((bar) => {
                  const ticketHeight = Math.min(100, ((bar.revenue || 0) / maxVal) * 100)
                  const fnbHeight = Math.min(100, ((bar.concessions || 0) / maxVal) * 100)
                  return (
                    <div key={bar.day} className="flex flex-col items-center gap-2 h-full justify-end group">
                      <div className="w-full max-w-[42px] flex items-end justify-center gap-1.5 h-full">
                        {/* Ticket bar */}
                        <div
                          className="w-1/2 rounded-t-md bg-purple-500/80 transition-all group-hover:bg-purple-400"
                          style={{ height: `${ticketHeight}%` }}
                          title={`Tickets: $${bar.revenue}`}
                        />
                        {/* F&B bar */}
                        <div
                          className="w-1/2 rounded-t-md bg-amber-500/80 transition-all group-hover:bg-amber-400"
                          style={{ height: `${fnbHeight}%` }}
                          title={`Concessions: $${bar.concessions}`}
                        />
                      </div>
                      <span className="text-xs font-semibold text-zinc-400 group-hover:text-white">
                        {bar.day}
                      </span>
                    </div>
                  )
                })
              })()}
            </div>
          </div>

          {/* Auditorium Utilization Matrix */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {circuitAuditoriums.map((scr) => {
              const matchingMovies = movies.filter(
                (m) =>
                  m.auditorium === scr.name
              )
              const titles = matchingMovies.map((m) => m.title).slice(0, 2).join(', ') || 'No current screenings'
              const rates = matchingMovies.flatMap((m) => (m.occupancyRate == null ? [] : [m.occupancyRate]))
              const avgOcc = rates.length > 0 ? Math.round(rates.reduce((acc, r) => acc + r, 0) / rates.length) : null

              return (
                <div key={scr.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-purple-400 uppercase">{scr.name}</span>
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-400">
                      {avgOcc === null ? 'NO DATA' : `${avgOcc}% AVG`}
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-bold text-white">{scr.format}</h4>
                  <p className="mt-1 truncate text-xs text-zinc-400">Showing: {titles}</p>
                  {scr.perk && <p className="mt-1 truncate text-[10px] text-zinc-500">{scr.perk}</p>}
                  <div className="mt-4 flex items-center justify-between text-xs text-zinc-300">
                    <span>{matchingMovies.length} title{matchingMovies.length === 1 ? '' : 's'}</span>
                    <span>{avgOcc === null ? '—' : `${avgOcc}%`} Occupancy</span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, avgOcc ?? 0)}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Resilience4j Circuit Breaker & Stripe Gateway Telemetry Card */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl border ${
                  circuitBreakerData?.simulateFailure
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                }`}>
                  <Zap className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">
                      Resilience4j Circuit Breaker & Stripe Gateway Telemetry
                    </h3>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${
                      circuitBreakerData?.state === 'OPEN'
                        ? 'bg-rose-950/60 text-rose-300 border-rose-600/40'
                        : circuitBreakerData?.state === 'HALF_OPEN'
                        ? 'bg-amber-950/60 text-amber-300 border-amber-600/40'
                        : 'bg-emerald-950/60 text-emerald-300 border-emerald-600/40'
                    }`}>
                      State: {circuitBreakerData?.state ?? 'UNKNOWN'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Adapting <span className="font-mono text-zinc-300">{circuitBreakerData?.provider ?? 'the payment gateway'}</span> via Adapter & Circuit Breaker patterns.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  aria-label="Refresh circuit breaker status"
                  onClick={refreshCircuitBreaker}
                  className="p-2 rounded-xl bg-zinc-800 text-zinc-400 hover:text-white transition"
                  title="Refresh Circuit Breaker Metrics"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  onClick={handleToggleCircuitFailure}
                  disabled={isTogglingCircuitFailure}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition active:scale-95 border ${
                    circuitBreakerData?.simulateFailure
                      ? 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500 shadow-lg shadow-rose-600/30'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700'
                  }`}
                >
                  <Zap className={`h-3.5 w-3.5 ${circuitBreakerData?.simulateFailure ? 'animate-pulse text-amber-300' : 'text-zinc-400'}`} />
                  {circuitBreakerData?.simulateFailure
                    ? 'Failure Active (Click to Heal)'
                    : 'Simulate Stripe 504 Timeout'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Gateway Target</span>
                <p className="font-mono text-zinc-200 mt-1">com.payment.StripePaymentGatewayClient</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Fallback Routine</span>
                <p className="font-mono text-zinc-200 mt-1">stripePaymentFallback() 15-Min Hold</p>
              </div>
              <div className="p-3 rounded-xl bg-zinc-950/60 border border-zinc-800/80">
                <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Health Status</span>
                <p className={`font-mono mt-1 font-semibold ${
                  circuitBreakerData?.simulateFailure ? 'text-rose-400' : 'text-emerald-400'
                }`}>
                  {!circuitBreakerData ? 'Unknown' : circuitBreakerData.simulateFailure ? '⚠️ SIMULATING FAILURE' : circuitBreakerData.state === 'CLOSED' ? '✓ HEALTHY' : circuitBreakerData.state}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Movie Studio & Catalog Management */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                aria-label="Search movies"
                placeholder="Search movies by title or genre..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 py-2.5 pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-purple-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3">
              <select
                aria-label="Genre"
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 px-4 text-xs font-semibold text-white focus:border-purple-500 focus:outline-none"
              >
                <option value="ALL">All Genres ({movies.length})</option>
                <option value="Sci-Fi">Sci-Fi</option>
                <option value="Action">Action</option>
                <option value="Epic">Epic</option>
                <option value="Drama">Drama</option>
                <option value="Romance">Romance</option>
                <option value="Horror">Horror</option>
              </select>

              <button
                onClick={() => setIsAddModalOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-purple-500"
              >
                <Plus className="h-4 w-4" />
                Add Movie
              </button>
            </div>
          </div>

          {/* Movies Data Table */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 shadow-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-950/60 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="py-4 px-6">Movie</th>
                  <th className="py-4 px-4">Genre / Release Date</th>
                  <th className="py-4 px-4">Auditorium & Shows</th>
                  <th className="py-4 px-4">Price</th>
                  <th className="py-4 px-4">Rating</th>
                  <th className="py-4 px-4">Occupancy</th>
                  <th className="py-4 px-4">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800 text-sm">
                {filteredMovies.map((movie) => (
                  <tr key={movie.id} className="hover:bg-zinc-800/40 transition-colors">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <img
                          src={movie.posterUrl}
                          alt={movie.title}
                          className="h-14 w-10 rounded-lg object-cover shadow border border-zinc-700"
                        />
                        <div>
                          <span className="font-bold text-white block">{movie.title}</span>
                          <span className="text-xs text-zinc-400 block line-clamp-1 max-w-xs">
                            {movie.synopsis}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span className="rounded-md bg-zinc-800 px-2 py-1 text-xs font-medium text-zinc-300">
                        {movie.genre}
                      </span>
                      <span className="text-xs text-zinc-400 block mt-1 font-mono">
                        {movie.releaseDate || movie.year} • {movie.duration}
                      </span>
                    </td>

                    <td className="py-4 px-4">
                      <span className="text-xs font-semibold text-zinc-200 block">{movie.auditorium}</span>
                      <span className="text-xs text-zinc-400 block mt-0.5">{movie.showtimes}</span>
                    </td>

                    <td className="py-4 px-4 font-bold text-emerald-400">
                      ${Number(movie.price).toFixed(2)}
                    </td>

                    <td className="py-4 px-4">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-400">
                          ★ {movie.rating}
                        </span>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className="text-rose-400 font-semibold" title="Rotten Tomatoes">🍅 {movie.rottenTomatoes ?? '—'}%</span>
                          <span className="text-indigo-400 font-semibold font-mono" title="Metacritic">M:{movie.metacritic ?? '—'}</span>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-zinc-200">{movie.occupancyRate ?? '—'}%</span>
                        <div className="w-16 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-indigo-400"
                            style={{ width: `${movie.occupancyRate ?? 0}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          movie.status === 'NOW_SHOWING'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                        }`}
                      >
                        {movie.status === 'NOW_SHOWING' ? 'Now Showing' : 'Upcoming'}
                      </span>
                    </td>

                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={() => handleDeleteMovie(movie.id, movie.title)}
                        className="rounded-lg p-2 text-zinc-400 hover:bg-rose-500/10 hover:text-rose-400 transition"
                        aria-label={`Delete ${movie.title}`}
                        title="Delete Movie"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Real-World Trends & Market Intel (Sourced via MCP) */}
      {activeTab === 'trends' && (
        <div className="space-y-8">
          {/* MCP Header Banner */}
          <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/30 via-zinc-900 to-zinc-950 p-5 space-y-2 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Model Context Protocol (MCP) Public Telemetry</h3>
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-mono font-semibold text-indigo-300 border border-indigo-500/30">
                  Tool: get_public_cinema_insights
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 font-mono">
                {analytics?.publicInsights?.source || 'Model Context Protocol (MCP)'}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              External market intelligence, national theatrical benchmarks, and public Rotten Tomatoes / Metacritic audience curves are retrieved live via MCP protocol calls.
            </p>
          </div>

          {/* National Industry Benchmarks vs CineMind */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-1">
              <span className="text-xs text-zinc-400">National Industry Avg Ticket</span>
              <div className="text-2xl font-black text-white">
                {analytics?.publicInsights?.nationalIndustryBenchmarks?.avgTicketPrice != null
                  ? `$${analytics.publicInsights.nationalIndustryBenchmarks.avgTicketPrice.toFixed(2)}`
                  : '—'}
              </div>
              <p className="text-[10px] text-zinc-500">
                CineMind Premium Avg: {usd(analytics?.kpis?.avgTicketPrice)}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-1">
              <span className="text-xs text-zinc-400">National Concession Attach</span>
              <div className="text-2xl font-black text-amber-400">
                {analytics?.publicInsights?.nationalIndustryBenchmarks?.concessionAttachRate != null
                  ? `${analytics.publicInsights.nationalIndustryBenchmarks.concessionAttachRate}%`
                  : '—'}
              </div>
              <p className="text-[10px] text-zinc-500">
                CineMind Attach: {analytics?.kpis?.fnbAttachRate ?? '—'}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Genre Demand Curves */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Box Office Genre Market Share</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Public admissions volume by genre via MCP</p>
                </div>
                <span className="text-[10px] font-mono text-purple-400 border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 rounded">
                  MCP Telemetry
                </span>
              </div>

              <div className="mt-6 space-y-4">
                {(analytics?.publicInsights?.publicGenreTrends ?? analytics?.genreTrends ?? []).length > 0 ? (
                  (analytics?.publicInsights?.publicGenreTrends ?? analytics?.genreTrends ?? []).map((gt) => (
                    <div key={gt.genre} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-200">{gt.genre}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-purple-400">{gt.share}% share</span>
                          {gt.growth && <span className="text-emerald-400 font-semibold">{gt.growth}</span>}
                          <span className="text-amber-400">★ {gt.sentiment} buzz</span>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-600 to-indigo-400"
                          style={{ width: `${gt.share * 2}%` }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-8 text-center text-xs text-zinc-500">
                    No genre trend telemetry available yet.
                  </div>
                )}
              </div>
            </div>

            {/* Consumer Insights & Format Trends */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Audience Sentiment</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">What audiences say right now</p>
                </div>
                <span className="text-[10px] font-mono text-indigo-400 border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 rounded">
                  MCP Telemetry
                </span>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-4 text-xs text-zinc-300 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-white">
                  <Sparkles className="h-4 w-4 text-purple-400" />
                  Key Audience Takeaway (MCP Synthesized)
                </div>
                <p className="leading-relaxed text-zinc-400">
                  {analytics?.publicInsights?.macroAudienceSentiment?.keyAudienceTakeaway ||
                    'Audience takeaway will be synthesized live when MCP public cinema insights are loaded.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Predictive AI Engine */}
      {activeTab === 'predictions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Automated Operational Directives</h3>
                <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-mono text-amber-300 border border-amber-500/30">
                  Agent: yield_intelligence
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">Autonomous swarm agent analyzing real-time box office velocity, yield uplift, and inventory attachment</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleGenerateAiRecommendations}
                disabled={isRegeneratingRecs}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black px-3.5 py-1.5 text-xs font-bold transition shadow-lg shadow-amber-500/20 disabled:opacity-50 active:scale-95 cursor-pointer"
              >
                <Sparkles className={`h-3.5 w-3.5 ${isRegeneratingRecs ? 'animate-spin' : ''}`} />
                {isRegeneratingRecs ? 'Analyzing Live Telemetry...' : 'Re-Analyze with AI Agent'}
              </button>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400">
                {analytics?.aiRecommendations?.length ?? 0} Active Directives
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {(analytics?.aiRecommendations && analytics.aiRecommendations.length > 0) ? (
              analytics.aiRecommendations.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 flex flex-col justify-between hover:border-zinc-700 transition"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          rec.severity === 'HIGH'
                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            : rec.severity === 'MEDIUM'
                            ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                            : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                        }`}
                      >
                        {rec.severity} PRIORITY
                      </span>
                      <span className="text-xs font-bold text-emerald-400">{rec.projectedLift}</span>
                    </div>

                    <h4 className="mt-3 text-base font-bold text-white">{rec.title}</h4>
                    <p className="mt-2 text-xs text-zinc-400 leading-relaxed">{rec.description}</p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-zinc-800 flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                    <Zap className="h-3.5 w-3.5 text-purple-400 shrink-0" />
                    Suggested: {rec.recommendedAction}
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-2 rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
                No active operational directives currently generated. Recommendations populate dynamically from live DB analytics.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 6: AST Promotions Manager */}
      {activeTab === 'promos' && (
        <AdminPromosTab onNotify={showNotice} />
      )}

      {/* Tab 5: Remote Config Bridge */}
      {activeTab === 'config' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/30 via-zinc-900 to-zinc-900 p-6 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <Sliders className="h-4 w-4" />
                  </span>
                  <h3 className="text-base font-bold text-white">The Remote Config Pattern Bridge</h3>
                  <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400 border border-emerald-500/20">
                    Live Runtime Control
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-400 max-w-2xl">
                  Connects PostgreSQL <code className="text-emerald-400 font-mono">system_configs</code> Single Source of Truth to the frontend via Redis L2 distributed caching and background SWR hydration. Mutate circuit parameters live with zero server restarts or client redeployments.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchDetailedConfigs}
                disabled={isLoadingConfigs}
                className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-700 hover:text-white transition disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingConfigs ? 'animate-spin' : ''}`} />
                Re-sync SSOT
              </button>
            </div>
          </div>

          {/* Grouped Config Cards */}
          {isLoadingConfigs && remoteConfigs.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-12 text-center text-sm text-zinc-400">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-emerald-400 mb-2" />
              Loading live configurations from PostgreSQL and Redis...
            </div>
          ) : (
            <div className="space-y-6">
              {['FEATURE', 'PRICING', 'FINTECH', 'FNB', 'CIRCUIT'].map((cat) => {
                const catConfigs = remoteConfigs.filter((c) => c.category === cat)
                if (catConfigs.length === 0) return null
                return (
                  <div key={cat} className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 shadow-lg">
                    <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                          {cat} CONFIGURATIONS
                        </span>
                        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                          {catConfigs.length} parameters
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-500">
                        SSOT: PostgreSQL • Cache: Redis
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {catConfigs.map((cfg) => {
                        const isBoolean = cfg.dataType === 'BOOLEAN'
                        const isTrue = cfg.configValue === 'true'
                        const isEditing = editingConfigKey === cfg.configKey

                        return (
                          <div
                            key={cfg.configKey}
                            className="flex flex-col justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4 transition hover:border-zinc-700"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-semibold text-white">
                                  {cfg.configKey}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500 rounded bg-zinc-900 px-1.5 py-0.5 border border-zinc-800">
                                  {cfg.dataType}
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                                {cfg.description}
                              </p>
                            </div>

                            <div className="mt-4 pt-3 border-t border-zinc-800/60 flex items-center justify-between gap-3">
                              {isBoolean ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleBooleanConfig(cfg.configKey, cfg.configValue)}
                                  disabled={isUpdatingConfig}
                                  className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                                    isTrue
                                      ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                                      : 'border border-zinc-700 bg-zinc-800/60 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                                  }`}
                                >
                                  <span className={`h-2 w-2 rounded-full ${isTrue ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-600'}`} />
                                  {isTrue ? 'ENABLED (LIVE)' : 'DISABLED'}
                                </button>
                              ) : isEditing ? (
                                <div className="flex items-center gap-2 w-full">
                                  <input
                                    type="text"
                                    aria-label={cfg.configKey}
                                    value={editingConfigVal}
                                    onChange={(e) => setEditingConfigVal(e.target.value)}
                                    className="flex-1 rounded-lg border border-emerald-500/50 bg-zinc-900 px-2.5 py-1 text-xs text-white focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleUpdateConfig(cfg.configKey, editingConfigVal)}
                                    disabled={isUpdatingConfig}
                                    className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-500 transition"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Cancel editing"
                                    onClick={() => setEditingConfigKey(null)}
                                    className="rounded-lg border border-zinc-700 px-2 py-1 text-xs text-zinc-400 hover:text-white"
                                  >
                                    ✕
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <div className="font-mono text-xs font-bold text-amber-300 truncate max-w-[200px]">
                                    {cfg.configValue}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingConfigKey(cfg.configKey)
                                      setEditingConfigVal(cfg.configValue)
                                    }}
                                    className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 transition"
                                  >
                                    Edit Live
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Movie Modal */}
      {isAddModalOpen && (
        <Modal
          label="Add new theatrical movie"
          onClose={() => setIsAddModalOpen(false)}
          overlayClassName="bg-black/80 backdrop-blur-sm"
          className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl"
        >
            <button
              aria-label="Close"
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              <Film className="h-5 w-5 text-purple-400" />
              <h3 className="text-lg font-bold text-white">Add New Theatrical Movie</h3>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              Add a new release to CineMind&apos;s live theater catalog. Use the AI Auto-Draft button to generate synopsis and pricing automatically.
            </p>

            <form onSubmit={handleCreateMovie} className="mt-6 space-y-4">
              <div>
                <label htmlFor="movie-movie-title" className="block text-xs font-semibold text-zinc-300 mb-1">Movie Title</label>
                <div className="flex gap-2">
                  <input
                    id="movie-movie-title"
                    type="text"
                    required
                    placeholder="e.g. Tron: Ares or Gladiator II"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAiDraft}
                    disabled={isDrafting || !newTitle.trim()}
                    className="flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-600/20 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-600/30 transition disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                    {isDrafting ? 'Drafting...' : '✨ Auto-Draft'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="movie-genre" className="block text-xs font-semibold text-zinc-300 mb-1">Genre</label>
                  <select
                    id="movie-genre"
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  >
                    <option value="Sci-Fi">Sci-Fi</option>
                    <option value="Action">Action</option>
                    <option value="Epic">Epic</option>
                    <option value="Drama">Drama</option>
                    <option value="Romance">Romance</option>
                    <option value="Horror">Horror</option>
                    <option value="Thriller">Thriller</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="movie-ticket-price" className="block text-xs font-semibold text-zinc-300 mb-1">Ticket Price ($)</label>
                  <input
                    id="movie-ticket-price"
                    type="number"
                    step="0.5"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="movie-duration" className="block text-xs font-semibold text-zinc-300 mb-1">Duration</label>
                  <input
                    id="movie-duration"
                    type="text"
                    required
                    value={newDuration}
                    onChange={(e) => setNewDuration(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="movie-theatrical-release-date" className="block text-xs font-semibold text-zinc-300 mb-1">Theatrical Release Date</label>
                  <input
                    id="movie-theatrical-release-date"
                    type="date"
                    required
                    value={newReleaseDate}
                    onChange={(e) => setNewReleaseDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none [color-scheme:dark]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="movie-auditorium" className="block text-xs font-semibold text-zinc-300 mb-1">Auditorium</label>
                <select
                  id="movie-auditorium"
                  value={newAuditorium}
                  onChange={(e) => setNewAuditorium(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                >
                  {circuitAuditoriums.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name} ({a.format})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="movie-showtimes" className="block text-xs font-semibold text-zinc-300 mb-1">Showtimes</label>
                <input
                  id="movie-showtimes"
                  type="text"
                  required
                  value={newShowtimes}
                  onChange={(e) => setNewShowtimes(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="movie-synopsis" className="block text-xs font-semibold text-zinc-300 mb-1">Synopsis</label>
                <textarea
                  id="movie-synopsis"
                  rows={2}
                  required
                  value={newSynopsis}
                  onChange={(e) => setNewSynopsis(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="movie-youtube-trailer-url" className="block text-xs font-semibold text-zinc-300">YouTube Trailer URL</label>
                  <span className="text-[10px] text-purple-400 font-mono">Watch/Shorts auto-embed converted</span>
                </div>
                <input
                  id="movie-youtube-trailer-url"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                  value={newTrailerUrl}
                  onChange={(e) => setNewTrailerUrl(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                />
                {trailerPreview && (
                  <div className="mt-2 rounded-xl overflow-hidden border border-zinc-800 bg-black aspect-video max-h-40 relative">
                    <iframe
                      src={trailerPreview}
                      title="Trailer Preview"
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="movie-director" className="block text-xs font-semibold text-zinc-300 mb-1">Director</label>
                  <input
                    id="movie-director"
                    type="text"
                    placeholder="e.g. Denis Villeneuve"
                    value={newDirector}
                    onChange={(e) => setNewDirector(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="movie-lead-cast" className="block text-xs font-semibold text-zinc-300 mb-1">Lead Cast</label>
                  <input
                    id="movie-lead-cast"
                    type="text"
                    placeholder="e.g. Timothée Chalamet, Zendaya"
                    value={newCast}
                    onChange={(e) => setNewCast(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="movie-mpaa-age-rating" className="block text-xs font-semibold text-zinc-300 mb-1">MPAA Age Rating</label>
                <select
                  id="movie-mpaa-age-rating"
                  value={newAgeRating}
                  onChange={(e) => setNewAgeRating(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-sm text-white focus:border-purple-500 focus:outline-none"
                >
                  <option value="G">G — General Audiences</option>
                  <option value="PG">PG — Parental Guidance Suggested</option>
                  <option value="PG-13">PG-13 — Parents Strongly Cautioned</option>
                  <option value="R">R — Restricted (Under 17 Requires Parent)</option>
                  <option value="NC-17">NC-17 — Adults Only</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-zinc-400 hover:bg-zinc-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-purple-600 px-5 py-2 text-xs font-semibold text-white shadow-lg shadow-purple-600/30 hover:bg-purple-500 transition"
                >
                  Save & Publish Movie
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  )
}
