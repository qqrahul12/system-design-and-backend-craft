'use client'

import { Tag, CheckCircle2, AlertCircle, X, Loader2 } from 'lucide-react'
import type { PromoDefinition, TicketQuote } from '@/services'

interface PromoCodePanelProps {
  activePromos: PromoDefinition[]
  promoCodeInput: string
  onPromoCodeChange: (val: string) => void
  appliedCode: string
  quote: TicketQuote | null
  isQuoting: boolean
  disabled?: boolean
  onApply: (code: string) => void
  onClear: () => void
}

export function PromoCodePanel({
  activePromos,
  promoCodeInput,
  onPromoCodeChange,
  appliedCode,
  quote,
  isQuoting,
  disabled,
  onApply,
  onClear,
}: PromoCodePanelProps) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 text-xs space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-purple-300">
          <Tag className="h-3.5 w-3.5 text-purple-400" />
          Promo Code
        </span>

        {activePromos.length > 0 && (
          <select
            aria-label="Select available promo"
            disabled={disabled || isQuoting}
            value={promoCodeInput}
            onChange={(e) => {
              const chosen = e.target.value
              if (chosen) onApply(chosen)
              else onClear()
            }}
            className="rounded-lg bg-zinc-950 border border-zinc-700 px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-purple-500"
          >
            <option value="">Choose Promo...</option>
            {activePromos.map((p) => (
              <option key={p.promoCode} value={p.promoCode}>
                {p.promoCode} — {p.title}
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          aria-label="Promo code"
          disabled={disabled || isQuoting}
          value={promoCodeInput}
          onChange={(e) => onPromoCodeChange(e.target.value.toUpperCase())}
          placeholder="Code (e.g. SQUAD3)"
          className="w-32 rounded-lg bg-zinc-950 border border-zinc-700 px-2.5 py-1 font-mono text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
        />

        <button
          type="button"
          disabled={disabled || isQuoting}
          onClick={() => onApply(promoCodeInput)}
          className="inline-flex items-center gap-1 rounded-lg bg-purple-600/30 border border-purple-500/40 px-2.5 py-1 font-semibold text-purple-200 hover:bg-purple-600/40 disabled:opacity-40 transition"
        >
          {isQuoting ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Apply'}
        </button>

        {appliedCode && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear promo code"
            title="Clear promo"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {appliedCode && quote && quote.rejectedReasons.length > 0 && (
        <div role="alert" className="flex items-center gap-1.5 text-[11px] text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{quote.rejectedReasons.join(' ')}</span>
        </div>
      )}

      {quote && quote.discount > 0 && (
        <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 text-emerald-300 font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            Applied {quote.appliedPromos.join(' + ')} (-${quote.discount.toFixed(2)})
          </span>
        </div>
      )}
    </div>
  )
}
