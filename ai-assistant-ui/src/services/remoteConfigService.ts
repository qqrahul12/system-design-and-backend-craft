import { apiClient } from './apiClient'

export interface SystemConfigDetail {
  configKey: string
  configValue: string
  category: string
  dataType: string
  description: string
  updatedAt: string
}

export type RemoteConfigDictionary = Record<string, unknown>

/**
 * Service Gateway for CineMind Remote Config SSOT.
 * Encapsulates network operations, typed endpoints, and cache-control headers.
 */
export const remoteConfigService = {
  /**
   * Fetches the dynamic configuration dictionary with typed values.
   */
  async getConfigs(): Promise<RemoteConfigDictionary> {
    return apiClient.get<RemoteConfigDictionary>('/api/v1/config')
  },

  /**
   * Fetches detailed metadata for all configuration entries (for Admin inspection).
   */
  async getDetailedConfigs(): Promise<SystemConfigDetail[]> {
    return apiClient.get<SystemConfigDetail[]>('/api/v1/config/details')
  },

  /**
   * Updates a configuration parameter live in PostgreSQL and evicts Redis cache.
   * Requires EXECUTIVE_ADMIN permission.
   */
  async updateConfig(key: string, value: unknown): Promise<SystemConfigDetail> {
    return apiClient.put<SystemConfigDetail>(`/api/v1/config/${encodeURIComponent(key)}`, { value })
  },
}
