'use client'

import { useState, useEffect, useCallback } from 'react'
import { Tag, Plus, RefreshCw, Power } from 'lucide-react'
import { getErrorMessage, promoService, type PromoDefinition } from '@/services'

interface AdminPromosTabProps {
  onNotify: (msg: string, type?: 'success' | 'error' | 'info', title?: string) => void
}

export function AdminPromosTab({ onNotify }: AdminPromosTabProps) {
  const [promos, setPromos] = useState<PromoDefinition[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [title, setTitle] = useState('')
  const [actionType, setActionType] = useState<'PERCENT_OFF' | 'FLAT_OFF'>('PERCENT_OFF')
  const [actionValue, setActionValue] = useState('10')
  const [minSeats, setMinSeats] = useState('2')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadPromos = useCallback(async () => {
    setIsLoading(true)
    try {
      const list = await promoService.getAllPromos()
      if (Array.isArray(list)) setPromos(list)
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, 'Failed to load promotions'), 'error', 'Promotions Error')
    } finally {
      setIsLoading(false)
    }
  }, [onNotify])

  useEffect(() => {
    loadPromos()
  }, [loadPromos])

  const handleToggle = async (code: string) => {
    try {
      const updated = await promoService.togglePromo(code)
      setPromos((prev) => prev.map((p) => (p.promoCode === code ? updated : p)))
      onNotify(`Promo ${code} is now ${updated.active ? 'ACTIVE' : 'PAUSED'}`, 'success', 'Promo Updated')
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, 'Failed to toggle promo'), 'error', 'Toggle Failed')
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!promoCode.trim() || !title.trim()) return
    setIsSubmitting(true)
    try {
      const ast = JSON.stringify({
        operator: 'SEAT_COUNT_GTE',
        value: Math.max(1, parseInt(minSeats, 10) || 1),
      })
      const created = await promoService.createPromo({
        promoCode: promoCode.trim().toUpperCase(),
        title: title.trim(),
        description: `Requires >= ${minSeats} seats`,
        ruleAstJson: ast,
        actionType,
        actionValue: parseFloat(actionValue) || 10,
        stackable: true,
        maxGlobalUses: 250,
        active: true,
      })
      setPromos((prev) => [created, ...prev])
      setPromoCode('')
      setTitle('')
      onNotify(`Created AST promotion ${created.promoCode}`, 'success', 'Promo Created')
    } catch (err: unknown) {
      onNotify(getErrorMessage(err, 'Failed to create promo'), 'error', 'Creation Failed')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Tag className="h-5 w-5 text-purple-400" />
            AST Promotion Rules &amp; Quota Governance
          </h2>
          <p className="text-xs text-zinc-400">
            Manage PostgreSQL SSOT promotion AST trees, atomic redemption counters, and stackability.
          </p>
        </div>
        <button
          type="button"
          onClick={loadPromos}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <form onSubmit={handleCreate} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
        <div>
          <label htmlFor="promo-promo-code" className="block text-[11px] text-zinc-400 mb-1">Promo Code</label>
          <input
            id="promo-promo-code"
            type="text"
            required
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="MATINEE20"
            className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs font-mono text-white"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="promo-title" className="block text-[11px] text-zinc-400 mb-1">Title</label>
          <input
            id="promo-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Matinee Duo Deal"
            className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white"
          />
        </div>
        <div>
          <label htmlFor="promo-action" className="block text-[11px] text-zinc-400 mb-1">Action</label>
          <select
            id="promo-action"
            value={actionType}
            onChange={(e) => setActionType(e.target.value as 'PERCENT_OFF' | 'FLAT_OFF')}
            className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-2 text-xs text-white"
          >
            <option value="PERCENT_OFF">PERCENT_OFF</option>
            <option value="FLAT_OFF">FLAT_OFF</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="promo-value" className="block text-[11px] text-zinc-400 mb-1">Value</label>
            <input
              id="promo-value"
              type="number"
              step="0.5"
              value={actionValue}
              onChange={(e) => setActionValue(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label htmlFor="promo-min-seats" className="block text-[11px] text-zinc-400 mb-1">Min Seats</label>
            <input
              id="promo-min-seats"
              type="number"
              min="1"
              value={minSeats}
              onChange={(e) => setMinSeats(e.target.value)}
              className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Add AST Promo
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {promos.map((p) => (
          <div key={p.promoCode} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-purple-300">{p.promoCode}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      p.active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {p.active ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white mt-0.5">{p.title}</p>
              </div>
              <button
                type="button"
                onClick={() => handleToggle(p.promoCode)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200"
              >
                <Power className="h-3 w-3" />
                {p.active ? 'Pause' : 'Activate'}
              </button>
            </div>
            <p className="text-xs text-zinc-400">{p.description}</p>
            <div className="text-[11px] font-mono text-zinc-400 bg-zinc-950 border border-zinc-800/80 rounded-lg p-2 overflow-x-auto">
              AST: {p.ruleAstJson}
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>
                Discount: <strong className="text-emerald-300">{p.actionType === 'PERCENT_OFF' ? `${p.actionValue}%` : `$${p.actionValue}`}</strong> ({p.stackable ? 'Stackable' : 'Exclusive'})
              </span>
              <span className="font-mono">
                Redeemed: {p.usedCount}{p.maxGlobalUses ? ` / ${p.maxGlobalUses}` : ''}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
