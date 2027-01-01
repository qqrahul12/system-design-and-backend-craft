'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, Crown, X } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'

interface SignInPromptModalProps {
  title: string
  description: string
  /** Page to return to after signing in */
  redirect: string
  onClose: () => void
  children?: ReactNode
}

/** Asks a guest to sign in before paying. Orders always belong to an account. */
export function SignInPromptModal({ title, description, redirect, onClose, children }: SignInPromptModalProps) {
  return (
    <Modal
      label={title}
      onClose={onClose}
      overlayClassName="bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      className="relative w-full max-w-lg rounded-2xl bg-[#141414] border border-[#282828] p-6 sm:p-7 shadow-2xl space-y-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800 transition"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-500/15 border border-purple-500/30 px-2.5 py-0.5 text-[11px] font-bold text-purple-300">
          <Crown className="h-3 w-3 text-amber-400" />
          <span>CineMind Patron Access</span>
        </div>
        <h3 className="text-xl font-black text-white tracking-tight">{title}</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
      </div>

      {children}

      <div className="pt-2 border-t border-zinc-800">
        <Link
          href={`/login?redirect=${encodeURIComponent(redirect)}`}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold text-xs text-white shadow-lg shadow-purple-600/30 transition"
        >
          <span>Sign In / Create Account</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Modal>
  )
}
