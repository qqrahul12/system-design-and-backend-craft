import { apiClient } from './apiClient';

export interface PromoDefinition {
  promoCode: string;
  title: string;
  description: string;
  ruleAstJson: string;
  actionType: 'PERCENT_OFF' | 'FLAT_OFF' | string;
  actionValue: number;
  stackable: boolean;
  exclusiveGroup?: string | null;
  maxGlobalUses?: number | null;
  usedCount: number;
  active: boolean;
}

export interface PromoEvaluationRequest {
  movieFormat: string;
  seatCount: number;
  subtotal: number;
  promoCode?: string;
  userRole?: string;
}

export interface PromoEvaluationResult {
  valid: boolean;
  appliedPromos: string[];
  rejectedReasons: string[];
  originalSubtotal: number;
  discountAmount: number;
  finalTotal: number;
  astTrace: string[];
}

export const promoService = {
  getActivePromos: (): Promise<PromoDefinition[]> =>
    apiClient.get<PromoDefinition[]>('/api/v1/promos/active'),

  getAllPromos: (): Promise<PromoDefinition[]> =>
    apiClient.get<PromoDefinition[]>('/api/v1/promos'),

  evaluatePromos: (payload: PromoEvaluationRequest): Promise<PromoEvaluationResult> =>
    apiClient.post<PromoEvaluationResult>('/api/v1/promos/evaluate', payload),

  createPromo: (payload: Partial<PromoDefinition>): Promise<PromoDefinition> =>
    apiClient.post<PromoDefinition>('/api/v1/promos', payload),

  togglePromo: (promoCode: string): Promise<PromoDefinition> =>
    apiClient.patch<PromoDefinition>(`/api/v1/promos/${encodeURIComponent(promoCode)}/toggle`),
};
