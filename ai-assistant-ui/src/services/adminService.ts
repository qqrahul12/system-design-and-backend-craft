import { AI_REQUEST, apiClient } from './apiClient';

export interface AdminKpis {
  totalGrossRevenue: number;
  /** Null when there is not enough history to compare against. */
  grossChangePct: number | null;
  totalTicketsSold: number;
  ticketsChangePct: number | null;
  avgTicketPrice: number;
  circuitOccupancyRate: number;
  concessionsRevenue: number;
  fnbAttachRate: number;
  nowShowingCount: number;
  totalCatalogCount: number;
}

export interface GenreTrend {
  genre: string;
  share: number;
  growth: string | null;
  sentiment: number;
}

export interface AiRecommendation {
  id: string;
  type: string;
  title: string;
  severity: string;
  projectedLift: string;
  description: string;
  recommendedAction: string;
}

export interface PublicInsights {
  source?: string;
  verifiedAt?: string;
  nationalIndustryBenchmarks?: {
    avgTicketPrice?: number | null;
    concessionAttachRate?: number | null;
  };
  macroAudienceSentiment?: {
    sentimentIndex?: number | null;
    inelasticPriceTolerance?: string | null;
    keyAudienceTakeaway?: string | null;
  };
  publicGenreTrends?: GenreTrend[];
}

export interface AdminAnalytics {
  kpis: AdminKpis;
  dailyRevenue: { day: string; revenue: number; tickets: number; concessions: number }[];
  genreTrends: GenreTrend[];
  aiRecommendations: AiRecommendation[];
  publicInsights?: PublicInsights;
}

export interface BriefingHighlight {
  category: string;
  headline: string;
  metric: string;
  badge?: string;
  detail: string;
  trend: 'positive' | 'action' | 'neutral';
}

export interface ExecutiveBriefingResponse {
  title?: string;
  briefing?: string;
  highlights?: BriefingHighlight[];
  strategicTakeaway?: string;
  generatedAt?: string;
  circuitStatus?: string | null;
  aiConfidence?: string | null;
}

export interface CircuitBreakerStatus {
  circuitBreaker: string;
  state: string; // CLOSED, OPEN, HALF_OPEN
  provider: string;
  simulateFailure: boolean;
}

export const adminService = {
  getAnalytics: (): Promise<AdminAnalytics> =>
    apiClient.get<AdminAnalytics>('/api/v1/admin/analytics', AI_REQUEST),

  generateBriefing: (): Promise<ExecutiveBriefingResponse> =>
    apiClient.post<ExecutiveBriefingResponse>('/api/v1/admin/briefing', undefined, AI_REQUEST),

  generateRecommendations: (): Promise<AiRecommendation[]> =>
    apiClient.post<AiRecommendation[]>('/api/v1/admin/recommendations/generate', undefined, AI_REQUEST),

  getCircuitBreakerStatus: (): Promise<CircuitBreakerStatus> =>
    apiClient.get<CircuitBreakerStatus>('/api/v1/admin/circuit-breaker/status'),

  toggleStripeFailure: (): Promise<{ simulateFailure: boolean; status: string }> =>
    apiClient.post('/api/v1/admin/circuit-breaker/toggle-stripe-failure'),
};
