'use client'

import { useCallback, useEffect, useState } from 'react'
import { AUTH_CHANGED_EVENT, authService, type UserPersona } from '@/services'

/**
 * The signed-in user, kept current across sign-in, sign-out and persona switches.
 * `user` is null while loading and when signed out.
 */
export function useAuth() {
  const [user, setUser] = useState<UserPersona | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const current = await authService.getCurrentUser()
      setUser(current?.isAuthenticated ? current : null)
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener(AUTH_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, refresh)
  }, [refresh])

  return { user, isAuthenticated: user !== null, isLoading, refresh }
}

/** Personas for the demo switcher. Empty unless the backend runs in demo mode. */
export function useDemoPersonas() {
  const [personas, setPersonas] = useState<UserPersona[]>([])
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    let isMounted = true
    const load = async () => {
      try {
        const config = await authService.getConfig()
        if (!config.demoPersonasEnabled || !isMounted) return
        const list = await authService.getPersonas()
        if (!isMounted) return
        setEnabled(true)
        setPersonas(Array.isArray(list) ? list : [])
      } catch {
        // No demo config means no switcher
      }
    }
    load()
    return () => {
      isMounted = false
    }
  }, [])

  return { enabled, personas }
}
