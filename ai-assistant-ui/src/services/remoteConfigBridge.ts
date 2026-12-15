import { remoteConfigService, RemoteConfigDictionary } from './remoteConfigService'
import { TOP_UP_PRESETS } from '@/config/walletConfigs'
import { QUICK_CASH_TENDERS } from '@/config/concessionsConfigs'

/**
 * Compile-time static defaults from src/config/ acting as zero-latency local fallbacks.
 */
export const STATIC_CONFIG_FALLBACKS: RemoteConfigDictionary = {
  'features.in_seat_delivery': true,
  'features.ai_agent_swarm': true,
  'features.split_bills': true,
  'features.dynamic_pricing': true,
  'pricing.surge_multiplier': 1.15,
  'pricing.imax_uplift': 5.0,
  'wallet.presets': [...TOP_UP_PRESETS],
  'concessions.tenders': [...QUICK_CASH_TENDERS],
  'circuit.cancellation_window_hours': 2,
  'circuit.operating_hours': '10:00 AM - 11:30 PM',
}

// In-memory runtime cache for the Remote Config Bridge
let currentConfigCache: RemoteConfigDictionary = { ...STATIC_CONFIG_FALLBACKS }
let isHydrated = false
const subscribers = new Set<(configs: RemoteConfigDictionary) => void>()

/**
 * Hydrates local in-memory configs with authoritative PostgreSQL SSOT via GET /api/v1/config.
 */
export async function hydrateRemoteConfig(): Promise<RemoteConfigDictionary> {
  try {
    const remote = await remoteConfigService.getConfigs()
    if (remote && typeof remote === 'object') {
      currentConfigCache = {
        ...STATIC_CONFIG_FALLBACKS,
        ...remote,
      }
      isHydrated = true
      subscribers.forEach((callback) => callback(currentConfigCache))
    }
  } catch (err) {
    console.debug('[RemoteConfigBridge] Network fetch failed, retaining static fallbacks', err)
  }
  return currentConfigCache
}

/**
 * Returns a typed remote configuration value, falling back gracefully to local default.
 */
export function getRemoteConfig<T>(key: string, fallback?: T): T {
  if (key in currentConfigCache) {
    return currentConfigCache[key] as T
  }
  if (fallback !== undefined) {
    return fallback
  }
  return STATIC_CONFIG_FALLBACKS[key] as T
}

/**
 * Helper checking if a specific system feature flag is enabled.
 */
export function isFeatureEnabled(featureKey: string, defaultValue = true): boolean {
  return Boolean(getRemoteConfig<boolean>(featureKey, defaultValue))
}

/**
 * Subscribes to runtime configuration changes.
 */
export function subscribeRemoteConfig(listener: (configs: RemoteConfigDictionary) => void): () => void {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

/**
 * Returns current snapshot of configuration dictionary.
 */
export function getRemoteConfigSnapshot(): RemoteConfigDictionary {
  return { ...currentConfigCache }
}
