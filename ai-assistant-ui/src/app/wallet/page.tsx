'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import {
  Wallet,
  CreditCard,
  ArrowUpRight,
  ArrowDownLeft,
  DollarSign,
  ShieldCheck,
  Zap,
  Sparkles,
  RefreshCw,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  Receipt,
  Eye,
  EyeOff,
  Film,
  UtensilsCrossed,
  Sliders,
  AlertCircle,
  Copy,
  ChevronRight,
  Coins,
  Building,
  Check,
} from 'lucide-react'
import {
  adminService,
  ApiError,
  formatCurrency,
  getCurrencySymbol,
  getErrorMessage,
  isCreditTransaction,
  notifyAuthChanged,
  Permissions,
  rbacPolicyEngine,
  walletService,
  type CircuitBreakerStatus,
  type WalletSummary,
  type WalletTransaction,
} from '@/services'
import { AlertBanner, Toast, type ToastMessage } from '@/components/ui/AlertToast'
import { Modal } from '@/components/ui/Modal'
import { RbacAccessShield } from '@/components/ui/RbacAccessShield'
import { TOP_UP_PRESETS, TRANSACTION_FILTERS } from '@/config'
import { useAuth } from '@/hooks/useAuth'
import { useCheckoutKey } from '@/hooks/useCheckoutKey'
import { useRemoteConfig } from '@/hooks/useRemoteConfig'

export default function WalletPage() {
  const { get: getRemoteConfig } = useRemoteConfig()
  const topUpPresets = getRemoteConfig<number[]>('wallet.presets', [...TOP_UP_PRESETS])

  const [wallet, setWallet] = useState<WalletSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isTopUpLoading, setIsTopUpLoading] = useState(false)
  const [topUpAmount, setTopUpAmount] = useState<number>(50)
  const [customAmount, setCustomAmount] = useState<string>('')
  const [filterType, setFilterType] = useState<string>('ALL')
  const [showCardNumber, setShowCardNumber] = useState(false)
  const [circuitBreaker, setCircuitBreaker] = useState<CircuitBreakerStatus | null>(null)
  const [selectedTxn, setSelectedTxn] = useState<WalletTransaction | null>(null)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [copiedCard, setCopiedCard] = useState(false)

  const { user: currentUser, isLoading: isLoadingAuth } = useAuth()
  const userEmail = currentUser?.email
  const isManager = rbacPolicyEngine.hasPermission(currentUser, Permissions.MANAGE_THEATRE)
  const canSeeCircuitBreaker = rbacPolicyEngine.hasPermission(currentUser, Permissions.ADMIN_ACCESS)

  // Cinema Manager Comp State
  const [managerViewMode, setManagerViewMode] = useState<'REGISTER_VAULT' | 'PERSONAL_WALLET'>('REGISTER_VAULT')
  const [compRecipient, setCompRecipient] = useState<string>('')
  const [compReason, setCompReason] = useState<string>('Service Recovery: Projection Sync Glitch')
  const [compAmount, setCompAmount] = useState<number>(25)
  const [isCompLoading, setIsCompLoading] = useState<boolean>(false)

  const finalTopUp = customAmount ? parseFloat(customAmount) || 0 : topUpAmount
  const recipientEmail = compRecipient.trim().toLowerCase()
  const topUpKey = useCheckoutKey(`topup:${userEmail}:${finalTopUp}`)
  const compKey = useCheckoutKey(`comp:${recipientEmail}:${compAmount}:${compReason}`)

  const handleIssueCustomerComp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!recipientEmail || compAmount <= 0) {
      showNotification('Enter the customer email and an amount greater than 0.', 'warning', 'Check the Comp')
      return
    }

    setIsCompLoading(true)
    try {
      await walletService.comp({ recipientEmail, amount: compAmount, reason: compReason }, compKey.getKey())
      compKey.renew()
      showNotification(`Credited ${formatCurrency(compAmount)} to ${recipientEmail}.`, 'success', 'Comp Issued')
      setCompRecipient('')
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 404
          ? `No customer is registered with ${recipientEmail}.`
          : getErrorMessage(err, 'The comp could not be issued.')
      showNotification(message, 'error', 'Comp Failed')
    } finally {
      setIsCompLoading(false)
    }
  }

  const showNotification = (
    msg: string,
    type: 'success' | 'error' | 'warning' | 'info' = 'info',
    title?: string
  ) => {
    setToast({
      type,
      title: title || (type === 'success' ? 'Wallet Credited' : type === 'error' ? 'Transaction Failed' : type === 'warning' ? 'Validation' : 'Wallet'),
      message: msg,
    })
  }

  const fetchWallet = useCallback(async () => {
    setIsLoading(true)
    try {
      setWallet(await walletService.getWalletSummary())
      setLoadError(null)
    } catch (err) {
      // Keep the last known balance
      setLoadError(getErrorMessage(err, 'The wallet could not be loaded'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    setWallet(null)
    if (userEmail) fetchWallet()
  }, [userEmail, fetchWallet])

  useEffect(() => {
    setCircuitBreaker(null)
    if (!canSeeCircuitBreaker) return
    adminService.getCircuitBreakerStatus().then(setCircuitBreaker).catch(() => {})
  }, [canSeeCircuitBreaker])

  const handleTopUp = async () => {
    if (finalTopUp <= 0) {
      showNotification('Please enter a valid top-up amount greater than 0.', 'warning', 'Invalid Amount')
      return
    }

    setIsTopUpLoading(true)
    try {
      await walletService.topUp(finalTopUp, topUpKey.getKey())
      topUpKey.renew()
      showNotification(`Added ${formatCurrency(finalTopUp, wallet?.currency)} CineCash.`, 'success', 'Top-Up Successful')
      setCustomAmount('')
      notifyAuthChanged()
      await fetchWallet()
    } catch (err) {
      showNotification(getErrorMessage(err, 'Top-up failed. You can safely try again.'), 'error', 'Payment Failed')
    } finally {
      setIsTopUpLoading(false)
    }
  }

  const copyCardNumber = () => {
    if (!wallet) return
    const textToCopy = wallet.walletId
    navigator.clipboard.writeText(textToCopy)
    setCopiedCard(true)
    setTimeout(() => setCopiedCard(false), 2500)
    showNotification(`Wallet ID (${textToCopy}) copied to clipboard`, 'info', 'Copied')
  }

  const filteredTransactions = (wallet?.recentTransactions ?? []).filter((tx) => {
    if (filterType === 'ALL') return true
    if (filterType === 'TOP_UP') return isCreditTransaction(tx.type)
    if (filterType === 'TICKET') return tx.type.includes('TICKET')
    if (filterType === 'CONCESSIONS') return tx.type.includes('CONCESSIONS')
    if (filterType === 'SPLIT') return tx.description.toLowerCase().includes('split') || tx.type.includes('SPLIT')
    return true
  })

  const isAuthorized = Boolean(
    currentUser &&
    rbacPolicyEngine.canAccessRoute(currentUser, '/wallet')
  )

  if (!isAuthorized && !isLoadingAuth) {
    return (
      <RbacAccessShield
        title="Patron Wallet Access Required"
        requiredPermissions={[Permissions.BOOK_SEATS, Permissions.ORDER_FNB]}
        currentUser={currentUser}
        description="The CineMind Digital Wallet requires an authenticated patron or manager session. Sign in to top up stored value, manage payment methods, and view double-entry ledger audits."
      />
    )
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 animate-fade-in pb-16">
      {/* Toast Notification */}
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      {loadError && <AlertBanner type="error" title="Wallet" message={loadError} />}

      {/* Cinema Manager Mode Switcher Pill */}
      {isManager && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-purple-950/20 border border-purple-500/30 p-2.5 rounded-2xl">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs font-semibold text-purple-200">
              {managerViewMode === 'REGISTER_VAULT'
                ? 'Customer Comps'
                : 'Manager Personal CineCash Stored Balance'}
            </span>
            <span className="text-[10px] font-mono text-purple-300 bg-purple-900/50 px-2 py-0.5 rounded border border-purple-500/40">
              Role: {currentUser?.roleDisplayName || currentUser?.role}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            <button
              onClick={() => setManagerViewMode('REGISTER_VAULT')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                managerViewMode === 'REGISTER_VAULT'
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>Customer Comps</span>
            </button>

            <button
              onClick={() => setManagerViewMode('PERSONAL_WALLET')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition ${
                managerViewMode === 'PERSONAL_WALLET'
                  ? 'bg-amber-500 text-black shadow-md shadow-amber-500/20 font-bold'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Personal Wallet</span>
            </button>
          </div>
        </div>
      )}

      {isManager && managerViewMode === 'REGISTER_VAULT' ? (
        <div className="space-y-8 animate-fade-in">
          {/* Manager Vault Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-800/80 pb-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-lg shadow-purple-600/30">
                <Building className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
                  <span>Customer Comp Desk</span>
                </h1>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Goodwill credits paid into a customer&apos;s CineCash wallet.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Registers: the backend keeps no drawer counts yet */}
            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center text-xs text-zinc-500 space-y-3">
                <Receipt className="mx-auto h-8 w-8 text-zinc-600" />
                <p className="font-semibold text-zinc-400">No register data</p>
                <p>Cash drawer counts are not recorded in CineMind, so there is nothing to reconcile here.</p>
              </div>
            </div>

            {/* Customer comp */}
            <div className="lg:col-span-5 space-y-4">
              <form onSubmit={handleIssueCustomerComp} className="rounded-2xl border border-purple-500/30 bg-zinc-950 p-5 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-amber-400" />
                      Issue a Comp
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      The credit goes straight into the customer&apos;s wallet
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="comp-recipient" className="text-xs font-semibold text-zinc-300 block">
                    Customer Email:
                  </label>
                  <input
                    id="comp-recipient"
                    type="email"
                    required
                    autoComplete="off"
                    value={compRecipient}
                    onChange={(e) => setCompRecipient(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Service Recovery Reason Presets */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-zinc-300">Compensation Justification:</p>
                  <div className="space-y-1.5 text-xs">
                    {[
                      { reason: 'Service Recovery: Projection Sync Glitch', defaultAmt: 25 },
                      { reason: 'Late Seating / Aisle Navigation Apology', defaultAmt: 15 },
                      { reason: 'Spilled F&B Item Replacement Goodwill', defaultAmt: 15 },
                      { reason: 'VIP Gold Member Hospitality Credit', defaultAmt: 50 },
                    ].map((item) => (
                      <button
                        key={item.reason}
                        type="button"
                        onClick={() => {
                          setCompReason(item.reason)
                          setCompAmount(item.defaultAmt)
                        }}
                        className={`w-full text-left p-2 rounded-xl border text-[11px] transition flex justify-between items-center ${
                          compReason === item.reason
                            ? 'bg-purple-950/40 border-purple-500/60 text-purple-200 font-semibold'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <span>{item.reason}</span>
                        <span className="font-mono font-bold text-amber-400">+${item.defaultAmt}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Amount */}
                <div className="space-y-1.5">
                  <label htmlFor="wallet-comp-credit-amount" className="text-xs font-semibold text-zinc-300 block">
                    Comp Credit Amount:
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-bold">$</span>
                    <input
                      id="wallet-comp-credit-amount"
                      type="number"
                      min="5"
                      max="250"
                      value={compAmount}
                      onChange={(e) => setCompAmount(parseFloat(e.target.value) || 0)}
                      className="w-full pl-7 pr-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-white font-mono font-bold text-sm focus:outline-none focus:border-purple-500"
                    />
                  </div>
                </div>

                {/* Dispatch Comp Button */}
                <button
                  type="submit"
                  disabled={isCompLoading || compAmount <= 0}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-black font-extrabold text-xs shadow-lg shadow-amber-500/20 transition active:scale-95 disabled:opacity-50"
                >
                  {isCompLoading
                    ? 'Transmitting Goodwill Credit...'
                    : `⚡ Authorize +$${compAmount.toFixed(2)} Comp`}
                </button>
              </form>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Page Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-800/80 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/20 text-purple-400 border border-purple-500/30">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
                CineCash Digital Wallet
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                  Live Ledger
                </span>
              </h1>
              <p className="text-xs text-zinc-400">
                Fintech stored-value account, 1-click tickets & concessions checkout, and squad expense settlement
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchWallet}
            disabled={isLoading}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-zinc-400 ${isLoading ? 'animate-spin' : ''}`} />
            Sync Ledger
          </button>
          <Link
            href="/split"
            className="flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs font-bold text-indigo-300 hover:bg-indigo-500/20 transition active:scale-95"
          >
            <Users className="h-3.5 w-3.5 text-indigo-400" />
            Squad SplitHub
          </Link>
        </div>
      </div>

      {/* Top Banner: Circuit Breaker & Resilience Telemetry */}
      {circuitBreaker && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-indigo-500/20 bg-indigo-950/20 p-4 text-xs">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl border ${circuitBreaker.state === 'OPEN' ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'}`}>
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <span className="font-bold text-white">Resilience4j Circuit Breaker Gateway: </span>
              <span className="text-zinc-300">
                Operating with <span className="font-mono text-indigo-300 font-semibold">{circuitBreaker.provider}</span> card adapter.
              </span>
              <span className="ml-2 inline-flex items-center gap-1 font-mono font-bold text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded">
                STATE: {circuitBreaker.state}
              </span>
            </div>
          </div>
          <Link href="/admin" className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 self-start sm:self-auto">
            Circuit Controls <ChevronRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      {/* Main Grid: Card & Top-Up */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Virtual CineCash Card & Loyalty Tier (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Card Presentation */}
          <div className="relative overflow-hidden rounded-3xl border border-purple-500/30 bg-gradient-to-br from-zinc-900 via-[#181226] to-[#0d0a14] p-7 shadow-2xl shadow-purple-950/30 text-white flex flex-col justify-between h-64 group">
            {/* Ambient Glows */}
            <div className="absolute -top-12 -right-12 h-44 w-44 rounded-full bg-purple-600/20 blur-3xl" />
            <div className="absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-indigo-600/15 blur-2xl" />

            {/* Top row */}
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-mono font-bold tracking-widest uppercase text-amber-300">
                  {currentUser?.membershipTier || 'CineMind Member'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-zinc-400">CONTACTLESS</span>
                <div className="h-3.5 w-3.5 rounded-full border border-zinc-400/60 border-t-transparent animate-pulse" />
              </div>
            </div>

            {/* Balance in Card */}
            <div className="relative z-10 my-auto">
              <span className="text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                Available Stored Balance
              </span>
              <div className="text-4xl font-extrabold tracking-tight text-white flex items-baseline gap-1 mt-0.5">
                <span className="text-2xl text-purple-400 font-bold">{getCurrencySymbol(wallet?.currency || 'USD')}</span>
                {wallet
                  ? wallet.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  : '—'}
                <span className="text-xs font-mono text-zinc-400 ml-1.5 font-normal">{wallet?.currency || 'USD'}</span>
              </div>
            </div>

            {/* Bottom Card Row */}
            <div className="relative z-10 flex items-end justify-between pt-2 border-t border-zinc-800/80">
              <div>
                <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest block">
                  Wallet ID
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-xs tracking-wider text-zinc-200">
                    {showCardNumber
                      ? (wallet?.walletId || 'No Wallet Active')
                      : (wallet?.walletId ? `•••• •••• ${wallet.walletId.slice(-4)}` : '•••• ••••')}
                  </span>
                  <button
                    onClick={() => setShowCardNumber(!showCardNumber)}
                    className="text-zinc-400 hover:text-white transition p-0.5"
                    aria-label={showCardNumber ? 'Hide wallet ID' : 'Show wallet ID'}
                    title={showCardNumber ? 'Hide' : 'Reveal'}
                  >
                    {showCardNumber ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </button>
                  <button
                    onClick={copyCardNumber}
                    className="text-zinc-400 hover:text-white transition p-0.5"
                    aria-label="Copy wallet ID"
                    title="Copy wallet ID"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Wallet currency */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-300">Wallet Currency</span>
              <span className="font-mono text-xs font-bold text-purple-400">
                {wallet?.currency || 'USD'} ({getCurrencySymbol(wallet?.currency || 'USD')})
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">CineCash is held in US dollars.</p>
          </div>
        </div>

        {/* Instant Top-Up Console (7 cols) */}
        <div className="lg:col-span-7 rounded-3xl border border-zinc-800 bg-zinc-900/60 p-7 flex flex-col justify-between space-y-6">
          <div>
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h3 className="text-base font-bold text-white">Instant Stored-Value Top-Up</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Reload CineCash from your card
                </p>
              </div>
              <span className="rounded-full bg-purple-500/10 border border-purple-500/30 px-3 py-1 text-xs font-bold text-purple-300">
                0% Reload Fee
              </span>
            </div>

            {/* Quick Amount Chips */}
            <div className="mt-6 space-y-3">
              <p className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">Select Top-Up Amount</p>
              <div className="grid grid-cols-4 gap-3">
                {topUpPresets.slice(0, 4).map((amt) => {
                  const isSelected = !customAmount && topUpAmount === amt
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setTopUpAmount(amt)
                        setCustomAmount('')
                      }}
                      className={`py-3 rounded-xl border text-sm font-extrabold transition active:scale-95 ${
                        isSelected
                          ? 'border-purple-500 bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                          : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:text-white'
                      }`}
                    >
                      +{getCurrencySymbol(wallet?.currency)}{amt}
                    </button>
                  )
                })}
              </div>

              {/* Custom Input */}
              <div className="relative mt-2">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-zinc-500 font-bold">{getCurrencySymbol(wallet?.currency)}</span>
                <input
                  type="number"
                  aria-label="Custom top-up amount"
                  min="5"
                  max="1000"
                  step="5"
                  placeholder="Or enter custom amount (e.g. 75)"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-8 py-3 text-sm text-white placeholder-zinc-500 focus:border-purple-500 focus:outline-none transition font-semibold"
                />
              </div>
            </div>

            <p className="mt-6 flex items-center gap-2 text-xs text-zinc-400">
              <CreditCard className="h-4 w-4 text-purple-400" /> Charged to your card
            </p>
          </div>

          {/* Action Row */}
          <div className="pt-4 border-t border-zinc-800 flex items-center justify-between">
            <div className="text-xs text-zinc-400">
              <span>Final Credited: </span>
              <span className="font-bold text-white text-sm">
                {formatCurrency(finalTopUp, wallet?.currency)}
              </span>
            </div>

            <button
              onClick={handleTopUp}
              disabled={isTopUpLoading}
              className="flex items-center gap-2 rounded-xl bg-purple-600 px-6 py-3 text-xs font-bold text-white hover:bg-purple-500 transition active:scale-95 shadow-lg shadow-purple-600/30 disabled:opacity-50"
            >
              {isTopUpLoading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Load {formatCurrency(finalTopUp, wallet?.currency)} to CineCash
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Real-Time Double-Entry Transaction Ledger */}
      <div className="rounded-3xl border border-zinc-800 bg-zinc-900/60 p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-800 pb-5">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Receipt className="h-4 w-4 text-purple-400" />
              Real-Time Ledger & Transaction Receipts
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Debits, reloads, and SplitMoney squad settlements
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {TRANSACTION_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterType === f.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-zinc-800/80 text-zinc-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Transactions Table */}
        <div className="overflow-x-auto">
          {filteredTransactions.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500">
              No transactions matching the &quot;{filterType}&quot; filter in CineCash ledger.
            </div>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {filteredTransactions.map((tx) => {
                const isPositive = isCreditTransaction(tx.type)
                return (
                  <button
                    type="button"
                    key={tx.txnId}
                    onClick={() => setSelectedTxn(tx)}
                    className="w-full text-left flex items-center justify-between py-4 px-2 hover:bg-zinc-800/40 rounded-xl transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                          isPositive
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                            : 'bg-zinc-800 border-zinc-700 text-zinc-300'
                        }`}
                      >
                        {isPositive ? (
                          <ArrowDownLeft className="h-5 w-5" />
                        ) : tx.type.includes('TICKET') ? (
                          <Film className="h-5 w-5 text-indigo-400" />
                        ) : tx.type.includes('CONCESSIONS') ? (
                          <UtensilsCrossed className="h-5 w-5 text-amber-400" />
                        ) : (
                          <ArrowUpRight className="h-5 w-5 text-zinc-400" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-white group-hover:text-purple-300 transition">
                            {tx.description}
                          </p>
                          <span className="text-[10px] font-mono text-zinc-500 border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 rounded">
                            {tx.txnId}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-500">
                          <Clock className="h-3 w-3" />
                          <span>{new Date(tx.timestamp).toLocaleString()}</span>
                          <span>•</span>
                          <span>Post-Balance: {formatCurrency(tx.balanceAfter, wallet?.currency)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`text-sm font-extrabold ${
                          isPositive ? 'text-emerald-400' : 'text-zinc-200'
                        }`}
                      >
                        {isPositive ? '+' : '-'}{formatCurrency(Math.abs(tx.amount), wallet?.currency)}
                      </span>
                      <span className="block text-[10px] font-semibold text-zinc-500 uppercase mt-0.5">
                        {tx.type}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
      </>
    )}

      {/* Transaction Receipt Modal */}
      {selectedTxn && (
        <Modal
          label="Transaction receipt"
          onClose={() => setSelectedTxn(null)}
          className="relative w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl space-y-5"
        >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">CineCash Transaction Receipt</h3>
              </div>
              <button
                aria-label="Close"
                onClick={() => setSelectedTxn(null)}
                className="text-zinc-400 hover:text-white p-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Transaction ID</span>
                <span className="font-mono font-bold text-white">{selectedTxn.txnId}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Description</span>
                <span className="font-semibold text-white text-right max-w-[240px] truncate">{selectedTxn.description}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Ledger Category</span>
                <span className="font-mono text-purple-300 font-semibold">{selectedTxn.type}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Amount</span>
                <span className="text-sm font-extrabold text-white">{formatCurrency(Math.abs(selectedTxn.amount), wallet?.currency)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Wallet Balance After</span>
                <span className="font-mono text-emerald-400 font-bold">{formatCurrency(selectedTxn.balanceAfter, wallet?.currency)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-800/60">
                <span className="text-zinc-400">Recorded At</span>
                <span className="text-zinc-300">{new Date(selectedTxn.timestamp).toUTCString()}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setSelectedTxn(null)}
                className="rounded-xl bg-purple-600 px-5 py-2 text-xs font-bold text-white hover:bg-purple-500 transition"
              >
                Close Receipt
              </button>
            </div>
        </Modal>
      )}
    </div>
  )
}
