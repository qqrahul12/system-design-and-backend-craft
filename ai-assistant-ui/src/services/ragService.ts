import { AI_REQUEST, apiClient } from './apiClient';

export interface RagIngestResult {
  title: string;
  chunksIndexed: number;
  message: string;
  status: string;
}

export interface Citation {
  source: string;
  snippet: string;
  relevanceScore: number;
}

export interface RagResponse {
  answer: string;
  citations: Citation[];
  totalIndexedChunks: number;
  processingTimeMs: number;
}

export const ragService = {
  ingest: (payload: { title: string; content: string; chunkSize?: number }): Promise<RagIngestResult> =>
    apiClient.post<RagIngestResult>('/api/v1/rag/ingest', { chunkSize: payload.chunkSize ?? 250, ...payload }, AI_REQUEST),

  query: (payload: { question: string; topK?: number }): Promise<RagResponse> =>
    apiClient.post<RagResponse>('/api/v1/rag/query', { topK: payload.topK ?? 3, ...payload }, AI_REQUEST),
};
