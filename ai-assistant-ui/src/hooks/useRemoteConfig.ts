'use client'

import { useState, useEffect } from 'react'
import {
  getRemoteConfigSnapshot,
  hydrateRemoteConfig,
  subscribeRemoteConfig,
  getRemoteConfig,
  isFeatureEnabled,
} from '@/services/remoteConfigBridge'
import { RemoteConfigDictionary } from '@/services/remoteConfigService'

/**
 * Headless Custom Hook implementing The Remote Config Pattern.
 * - Instant Boot: Initializes immediately with local src/config/ fallbacks.
 * - Background SWR: Revalidates against GET /api/v1/config.
 * - Observer Teardown: Unsubscribes on unmount to prevent memory leaks.
 */
export function useRemoteConfig() {
  const [configs, setConfigs] = useState<RemoteConfigDictionary>(getRemoteConfigSnapshot)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    // 1. Subscribe to reactive changes
    const unsubscribe = subscribeRemoteConfig((latest) => {
      setConfigs({ ...latest })
    })

    // 2. Background revalidation
    setIsLoading(true)
    hydrateRemoteConfig().finally(() => {
      setIsLoading(false)
    })

    // 3. Observer Teardown
    return () => {
      unsubscribe()
    }
  }, [])

  return {
    configs,
    isLoading,
    get: getRemoteConfig,
    isEnabled: isFeatureEnabled,
    reload: hydrateRemoteConfig,
  }
}
