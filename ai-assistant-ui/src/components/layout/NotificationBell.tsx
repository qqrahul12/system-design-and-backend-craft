'use client'

import { useState, useRef, useEffect } from 'react'
import { Bell, CheckCircle2, Sparkles, AlertTriangle } from 'lucide-react'
import { useNotificationStream } from '@/hooks/useNotificationStream'

interface NotificationBellProps {
  isAuthenticated: boolean
}

export function NotificationBell({ isAuthenticated }: NotificationBellProps) {
  const { notifications, unreadCount, markAsRead } = useNotificationStream(isAuthenticated)
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [])

  if (!isAuthenticated) {
    return null
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Notifications"
        aria-expanded={isOpen}
        className="relative p-2 rounded-full bg-[#161616] hover:bg-[#222] border border-[#282828] text-zinc-300 hover:text-white transition"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-purple-600 text-[10px] font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-[#141414] border border-[#282828] shadow-2xl p-3 z-50">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#222]">
            <span className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-400" />
              Outbox Notifications
            </span>
            <span className="text-[10px] font-mono text-zinc-400">
              {unreadCount} unread
            </span>
          </div>

          {notifications.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              No outbox notifications yet. Book a ticket or pay with CineCash to see live events.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2">
              {notifications.map((n) => (
                <button
                  key={n.notificationId}
                  type="button"
                  onClick={() => !n.read && markAsRead(n.notificationId)}
                  className={`w-full text-left p-2.5 rounded-xl border transition ${
                    n.read
                      ? 'bg-[#111] border-[#1f1f1f] opacity-75'
                      : 'bg-purple-950/20 border-purple-500/30 hover:border-purple-400/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      {n.eventType === 'SAGA_COMPENSATED' ? (
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      )}
                      {n.title}
                    </span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-purple-400 shrink-0 mt-1" />}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1">{n.message}</p>
                  <div className="text-[9px] font-mono text-zinc-500 mt-1">
                    {n.channel} · {n.eventType}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
