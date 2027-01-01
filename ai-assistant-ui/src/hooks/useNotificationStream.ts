'use client'

import { useState, useEffect, useCallback } from 'react'
import { notificationService, type NotificationMessage } from '@/services'

/**
 * Custom Hook subscribing to RBAC-scoped user notifications via WebFlux SSE.
 * Enforces Observer & Teardown hygiene (closes the stream on unmount or sign-out).
 */
export function useNotificationStream(isAuthenticated: boolean) {
  const [notifications, setNotifications] = useState<NotificationMessage[]>([])

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([])
      return
    }
    try {
      const list = await notificationService.getNotifications()
      if (Array.isArray(list)) {
        setNotifications(list)
      }
    } catch {
      // Silently ignore transient fetch errors
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([])
      return
    }

    refresh()

    const es = notificationService.openStream()
    es.onresume = refresh
    es.addEventListener('notification', (event: MessageEvent) => {
      try {
        const msg: NotificationMessage = JSON.parse(event.data)
        setNotifications((prev) => {
          if (prev.some((n) => n.notificationId === msg.notificationId)) return prev
          return [msg, ...prev].slice(0, 30)
        })
      } catch {
        // Ignore malformed SSE payload
      }
    })

    return () => {
      es.close()
    }
  }, [isAuthenticated, refresh])

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      await notificationService.markRead(notificationId)
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === notificationId ? { ...n, read: true } : n))
      )
    } catch {
      // Ignore transient errors
    }
  }, [])

  const unreadCount = notifications.filter((n) => !n.read).length

  return {
    notifications,
    unreadCount,
    markAsRead,
    refresh,
  }
}
