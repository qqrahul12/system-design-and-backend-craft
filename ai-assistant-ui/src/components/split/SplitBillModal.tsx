'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Loader2, Users, X } from 'lucide-react'
import { getErrorMessage, splitService, type SplitExpense, type SplitUser } from '@/services'
import { Modal } from '@/components/ui/Modal'

interface SplitBillModalProps {
  name: string
  /** Amount that was really charged, as returned by the server */
  totalAmount: number
  referenceType: 'MOVIE_TICKET' | 'CONCESSION_ORDER'
  referenceId: string
  currentUserEmail: string
  onClose: () => void
}

const displayName = (u: SplitUser) => u.fullName || u.name || `${u.firstName} ${u.lastName}`.trim() || u.email

/** Lets the payer pick who shares a bill, then shows each share. Members settle their own share. */
export function SplitBillModal({
  name,
  totalAmount,
  referenceType,
  referenceId,
  currentUserEmail,
  onClose,
}: SplitBillModalProps) {
  const [users, setUsers] = useState<SplitUser[] | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [expense, setExpense] = useState<SplitExpense | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    splitService
      .getUsers()
      .then(setUsers)
      .catch((err) => setError(getErrorMessage(err, 'Your squad could not be loaded')))
  }, [])

  const isMe = (u: SplitUser) => u.email?.toLowerCase() === currentUserEmail.toLowerCase()
  const friends = (users ?? []).filter((u) => !isMe(u))

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const handleCreate = async () => {
    setIsCreating(true)
    setError(null)
    try {
      const me = users?.find(isMe)
      setExpense(
        await splitService.createSplit({
          name,
          totalAmount,
          memberUserIds: me ? [me.id, ...selectedIds] : selectedIds,
          referenceType,
          referenceId,
        })
      )
    } catch (err) {
      setError(getErrorMessage(err, 'The bill could not be split'))
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <Modal
      label="Split with CineMind Squad"
      onClose={onClose}
      overlayClassName="bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto"
      className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-indigo-500/30 bg-[#121214] p-6 shadow-2xl space-y-5 my-8"
    >
      <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <Users className="h-4 w-4" />
            </div>
            <h3 className="text-lg font-bold text-white tracking-tight">Split with CineMind Squad</h3>
          </div>
          <p className="mt-1 text-xs text-zinc-400">{name}</p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="rounded-lg p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex items-center justify-between p-4 rounded-xl bg-zinc-900 border border-zinc-800">
        <div>
          <span className="text-[10px] uppercase font-bold text-zinc-500 tracking-wider">Total Bill</span>
          <p className="text-2xl font-black text-white">${(expense?.totalAmount ?? totalAmount).toFixed(2)}</p>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">Paid By (Full)</span>
          <p className="text-sm font-semibold text-zinc-200">You</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-300">
          {error}
        </p>
      )}

      {expense ? (
        <div className="space-y-2">
          <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider block">
            Squad Shares ({expense.shares.length} members)
          </span>
          {expense.shares.map((share) => {
            const isPayer = share.userId === expense.paidByUserId
            return (
              <div
                key={share.userId}
                className="flex items-center justify-between p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-xs font-bold text-white shadow">
                    {share.userName?.charAt(0) ?? 'U'}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">
                      {share.userName} {isPayer ? '(You)' : ''}
                    </p>
                    <p className="text-[11px] font-mono text-zinc-400">${share.shareAmount.toFixed(2)}</p>
                  </div>
                </div>
                {isPayer || share.isPaid ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-950/40 border border-emerald-500/20 px-2 py-1 rounded-lg">
                    <CheckCircle2 className="h-3 w-3" /> {isPayer ? 'Payer (Settled)' : 'Paid'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-950/40 border border-amber-500/20 px-2 py-1 rounded-lg">
                    <Clock className="h-3 w-3" /> Pending
                  </span>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">
            Who shares this bill?
          </legend>
          {users === null && !error && <p className="text-xs text-zinc-500">Loading your squad...</p>}
          {users !== null && friends.length === 0 && (
            <p className="text-xs text-zinc-500">There is nobody to split with yet.</p>
          )}
          {friends.map((u) => (
            <label
              key={u.id}
              className="flex items-center gap-3 p-3 rounded-xl bg-zinc-900/60 border border-zinc-800/80 hover:border-zinc-700 transition cursor-pointer text-xs font-bold text-white"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(u.id)}
                onChange={() => toggle(u.id)}
                className="accent-indigo-500"
              />
              {displayName(u)}
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-800">
        <span className="text-[11px] text-zinc-500">
          {expense ? 'Each member settles their own share on the Split page.' : 'Shares are equal and include you.'}
        </span>
        {expense ? (
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 transition"
          >
            Done
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCreate}
            disabled={isCreating || selectedIds.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 transition"
          >
            {isCreating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Split Bill
          </button>
        )}
      </div>
    </Modal>
  )
}
