import { apiClient } from './apiClient';
import { openLiveStream, type LiveStream } from './liveStream';

export interface NotificationMessage {
  notificationId: string;
  userId: string;
  channel: string;
  title: string;
  message: string;
  eventType: string;
  referenceId?: string | null;
  read: boolean;
  createdAt: string;
}

export interface OutboxEvent {
  eventId: string;
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  userId: string;
  payloadJson: string;
  idempotencyKey: string;
  status: 'PENDING' | 'PROCESSING' | 'DISPATCHED' | 'FAILED_DLQ' | string;
  retryCount: number;
  lastError?: string | null;
  nextAttemptAt?: string | null;
  createdAt: string;
  processedAt?: string | null;
}

export const notificationService = {
  getNotifications: (): Promise<NotificationMessage[]> =>
    apiClient.get<NotificationMessage[]>('/api/v1/notifications'),

  markRead: (notificationId: string): Promise<{ notificationId: string; read: boolean }> =>
    apiClient.post<{ notificationId: string; read: boolean }>(`/api/v1/notifications/${notificationId}/read`),

  getOutboxEvents: (limit = 30): Promise<OutboxEvent[]> =>
    apiClient.get<OutboxEvent[]>(`/api/v1/outbox/events?limit=${limit}`),

  retryOutboxEvent: (eventId: string): Promise<{ eventId: string; status: string }> =>
    apiClient.post<{ eventId: string; status: string }>(`/api/v1/outbox/events/${eventId}/retry`),

  /** Emits `notification` events. The caller must close it. */
  openStream: (): LiveStream => openLiveStream('/api/v1/notifications/stream'),
};
