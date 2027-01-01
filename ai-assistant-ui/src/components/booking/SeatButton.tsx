'use client'

import { Accessibility, Crown } from 'lucide-react'
import { getSeatTierStyle } from '@/config'
import { getSeatPhysicalRotation, getSeatSightline } from '@/lib/seatSightline'
import type { Seat, SeatTierInfo } from '@/services'

interface SeatButtonProps {
  seat: Seat
  /** Its price is the starting price; the quote decides the final one */
  tier?: SeatTierInfo
  centerLine: number
  isSelected: boolean
  isOccupied: boolean
  /** Held by somebody else */
  isLocked: boolean
  isAiPick: boolean
  /** Staff may pick held seats to release them */
  canPickLocked: boolean
  isCurved: boolean
  showAngle: boolean
  onToggle: (seatId: string) => void
  onHover: (seatId: string | null) => void
}

export function SeatButton({
  seat,
  tier,
  centerLine,
  isSelected,
  isOccupied,
  isLocked,
  isAiPick,
  canPickLocked,
  isCurved,
  showAngle,
  onToggle,
  onHover,
}: SeatButtonProps) {
  const seatId = seat.id
  const price = tier?.price
  const note = isOccupied ? 'Occupied' : isLocked ? 'Held by another guest' : isAiPick ? 'AI Suggestion' : ''
  const label = [seatId, tier?.name, price !== undefined && `from $${price.toFixed(2)}`, note]
    .filter(Boolean)
    .join(' • ')

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      aria-label={label}
      disabled={isOccupied || (isLocked && !canPickLocked)}
      onClick={() => onToggle(seatId)}
      onMouseEnter={() => onHover(seatId)}
      onMouseLeave={() => onHover(null)}
      style={
        isCurved
          ? { transform: `rotate(${getSeatPhysicalRotation(seat, centerLine)}deg)` }
          : undefined
      }
      className={`relative h-10 w-10 sm:h-11 sm:w-11 rounded-lg flex flex-col items-center justify-center text-xs font-mono font-bold transition-all active:scale-95 ${
        isSelected
          ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/40 ring-2 ring-emerald-300 scale-105 z-10'
          : isOccupied
          ? 'bg-zinc-900/60 text-zinc-700 border border-zinc-800/80 cursor-not-allowed opacity-60'
          : isLocked
          ? canPickLocked
            ? 'bg-amber-950/40 text-amber-300 border border-amber-500/60 ring-1 ring-amber-500/40 cursor-pointer'
            : 'bg-purple-950/40 text-purple-400 border border-purple-500/40 cursor-not-allowed'
          : getSeatTierStyle(seat.tier).seat
      }`}
      title={label}
    >
      <div className="flex items-center gap-0.5">
        {seat.tier === 'VIP_RECLINER' && !isOccupied && (
          <Crown className="h-2.5 w-2.5 text-amber-400" />
        )}
        {seat.tier === 'ACCESSIBLE' && !isOccupied && (
          <Accessibility className="h-2.5 w-2.5 text-cyan-400" />
        )}
        <span>{seatId}</span>
      </div>
      {isOccupied ? (
        <span className="text-[9px] text-zinc-600 leading-none">✕</span>
      ) : showAngle ? (
        <span className="text-[9px] font-mono text-cyan-300 leading-none">
          {getSeatSightline(seat, centerLine).horizontalAngle}°
        </span>
      ) : (
        price !== undefined && <span className="text-[9px] opacity-70 leading-none">${price.toFixed(2)}</span>
      )}
    </button>
  )
}
