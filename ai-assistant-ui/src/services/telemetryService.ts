import { apiClient } from './apiClient';

export interface TraceSpan {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  name: string;
  service: string;
  startTime: string;
  durationMs: number;
  status: 'OK' | 'ERROR' | 'BLOCKED';
  attributes: Record<string, unknown>;
}

export interface TraceRecord {
  traceId: string;
  operationName: string;
  startTime: string;
  totalDurationMs: number;
  status: string;
  spanCount: number;
  spans: TraceSpan[];
}

export const telemetryService = {
  getTraces: (): Promise<TraceRecord[]> =>
    apiClient.get<TraceRecord[]>('/api/v1/telemetry/traces'),

  getTraceById: (id: string): Promise<TraceRecord> =>
    apiClient.get<TraceRecord>(`/api/v1/telemetry/traces/${id}`),
};
