'use client'

import { useState } from 'react'
import { Tag, CheckCircle2, AlertCircle, ChevronDown, ChevronUp, X, Loader2 } from 'lucide-react'
import type { PromoDefinition, PromoEvaluationResult } from '@/services'

interface PromoCodePanelProps {
  activePromos: PromoDefinition[]
  promoCodeInput: string
  onPromoCodeChange: (val: string) => void
  evaluation: PromoEvaluationResult | null
  isEvaluating: boolean
  promoError: string | null
  disabled?: boolean
  onApply: (code?: string) => void
  onClear: () => void
}

export function PromoCodePanel({
  activePromos,
  promoCodeInput,
  onPromoCodeChange,
  evaluation,
  isEvaluating,
  promoError,
  disabled,
  onApply,
  onClear,
}: PromoCodePanelProps) {
  const [showAstTrace, setShowAstTrace] = useState(false)

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 px-3 py-2.5 text-xs space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-purple-300">
          <Tag className="h-3.5 w-3.5 text-purple-400" />
          AST Promo
        </span>

        {activePromos.length > 0 && (
          <select
            aria-label="Select available promo"
            disabled={disabled || isEvaluating}
            value={promoCodeInput}
            onChange={(e) => {
              const chosen = e.target.value
              onPromoCodeChange(chosen)
              if (chosen) onApply(chosen)
              else onClear()
            }}
            className="rounded-lg bg-zinc-950 border border-zinc-700 px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-purple-500"
          >
            <option value="">Auto Best Deal / Choose Promo...</option>
            {activePromos.map((p) => (
              <option key={p.promoCode} value={p.promoCode}>
                {p.promoCode} — {p.title}
              </option>
            ))}
          </select>
        )}

        <input
          type="text"
          disabled={disabled || isEvaluating}
          value={promoCodeInput}
          onChange={(e) => onPromoCodeChange(e.target.value.toUpperCase())}
          placeholder="Code (e.g. SQUAD3)"
          className="w-32 rounded-lg bg-zinc-950 border border-zinc-700 px-2.5 py-1 font-mono text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-purple-500"
        />

        <button
          type="button"
          disabled={disabled || isEvaluating}
          onClick={() => onApply()}
          className="inline-flex items-center gap-1 rounded-lg bg-purple-600/30 border border-purple-500/40 px-2.5 py-1 font-semibold text-purple-200 hover:bg-purple-600/40 disabled:opacity-40 transition"
        >
          {isEvaluating ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Evaluate'}
        </button>

        {evaluation && (
          <button
            type="button"
            onClick={onClear}
            title="Clear promo"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {promoError && (
        <div className="flex items-center gap-1.5 text-[11px] text-rose-400">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{promoError}</span>
        </div>
      )}

      {evaluation && evaluation.valid && evaluation.discountAmount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Applied {evaluation.appliedPromos.join(' + ')} (-${evaluation.discountAmount.toFixed(2)})
            </span>
          </div>
          {evaluation.astTrace && evaluation.astTrace.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAstTrace((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-200/80 hover:text-white"
            >
              AST Trace {showAstTrace ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          )}
        </div>
      )}

      {showAstTrace && evaluation?.astTrace && evaluation.astTrace.length > 0 && (
        <div className="rounded-lg bg-zinc-950 border border-zinc-800 p-2 font-mono text-[10px] text-zinc-300 space-y-1">
          {evaluation.astTrace.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
      )}
    </div>
  )
}
