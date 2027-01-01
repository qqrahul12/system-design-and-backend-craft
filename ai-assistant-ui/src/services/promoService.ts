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

export const promoService = {
  getActivePromos: (): Promise<PromoDefinition[]> =>
    apiClient.get<PromoDefinition[]>('/api/v1/promos/active'),

  getAllPromos: (): Promise<PromoDefinition[]> =>
    apiClient.get<PromoDefinition[]>('/api/v1/promos'),

  createPromo: (payload: Partial<PromoDefinition>): Promise<PromoDefinition> =>
    apiClient.post<PromoDefinition>('/api/v1/promos', payload),

  togglePromo: (promoCode: string): Promise<PromoDefinition> =>
    apiClient.patch<PromoDefinition>(`/api/v1/promos/${encodeURIComponent(promoCode)}/toggle`),
};
