import { AI_REQUEST, apiClient } from './apiClient';

export interface LlmOpsMetrics {
  totalRequests: number;
  cacheHits: number;
  cacheMisses: number;
  hitRatePercentage: number;
  totalSavedLatencyMs: number;
  activeCachedEntries: number;
  estimatedCostSavedUsd: number;
}

export interface ChatReply {
  response: string;
  model?: string;
  conversationId?: string;
}

export const llmopsService = {
  getMetrics: (): Promise<LlmOpsMetrics> => apiClient.get<LlmOpsMetrics>('/api/v1/llmops/metrics'),

  clearCache: (): Promise<{ status: string; message: string }> =>
    apiClient.post('/api/v1/llmops/cache/clear'),

  sendChatMessage: (message: string, provider = 'groq', signal?: AbortSignal): Promise<ChatReply> =>
    apiClient.post<ChatReply>(
      `/api/v1/chat?provider=${encodeURIComponent(provider)}`,
      { message },
      { ...AI_REQUEST, signal }
    ),

  streamChatMessage: (message: string, provider: string, signal?: AbortSignal): Promise<Response> =>
    apiClient.stream(`/api/v1/chat/stream?${new URLSearchParams({ message, provider })}`, signal),
};
