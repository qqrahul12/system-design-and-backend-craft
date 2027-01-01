import { apiClient } from './apiClient';

export interface SessionEvent {
  id?: string;
  role?: 'user' | 'assistant';
  content?: string;
  model?: string;
  timestamp?: string;
}

export interface SessionSummary {
  sessionId: string;
  title: string;
  type: string;
  createdAt: string;
  lastActiveAt: string;
  interactionCount: number;
  lastPreview?: string;
  events?: SessionEvent[];
}

export const sessionService = {
  listSessions: (): Promise<SessionSummary[]> =>
    apiClient.get<SessionSummary[]>('/api/v1/sessions'),

  getSession: (id: string): Promise<SessionSummary> =>
    apiClient.get<SessionSummary>(`/api/v1/sessions/${encodeURIComponent(id)}`),

  saveSession: (session: SessionSummary): Promise<SessionSummary> =>
    apiClient.post<SessionSummary>('/api/v1/sessions', session),

  deleteSession: (id: string): Promise<void> =>
    apiClient.delete(`/api/v1/sessions/${encodeURIComponent(id)}`),
};
