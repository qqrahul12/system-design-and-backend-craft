import { apiClient, idempotencyHeader } from './apiClient';

export interface ConcessionItem {
  id: string;
  name: string;
  category: string;
  price: number;
  calories: number;
  icon: string;
  dietary?: string[];
  genrePairings?: string[];
  description: string;
  inStock?: boolean;
}

export interface ConcessionCombo {
  id: string;
  name: string;
  items: ConcessionItem[];
  originalPrice: number;
  comboPrice: number;
  savings: number;
  aiRationale: string;
  matchedGenre: string;
}

export interface ConcessionOrderLine {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface ConcessionOrder {
  orderId: string;
  userId?: string;
  items: ConcessionOrderLine[];
  totalAmount: number;
  deliverySeat: string;
  status: string;
  estimatedMinutes: number;
  createdAt: string;
}

export interface ConcessionCartLine {
  id: string;
  quantity: number;
}

export type ConcessionDiscount = 'NONE' | 'STAFF_20' | 'VIP_COMP';
export type ConcessionPaymentMethod = 'WALLET' | 'CARD' | 'CASH';

export interface ConcessionQuote {
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

export interface PlaceConcessionOrderRequest {
  items: ConcessionCartLine[];
  deliverySeat: string;
  paymentMethod: ConcessionPaymentMethod;
  discountType?: ConcessionDiscount;
}

/** Server-Sent Events carrying a ConcessionOrder under the event name `order-update`. */
export const ORDER_EVENTS_PATH = '/api/v1/concessions/orders/stream';

export const concessionsService = {
  getMenu: (): Promise<ConcessionItem[]> =>
    apiClient.get<ConcessionItem[]>('/api/v1/concessions/menu'),

  /** The caller's own orders, or every order with scope 'all' (staff only). */
  getOrders: (scope?: 'all'): Promise<ConcessionOrder[]> =>
    apiClient.get<ConcessionOrder[]>(`/api/v1/concessions/orders${scope ? '?scope=all' : ''}`),

  recommendCombos: (genre: string, partySize: number): Promise<ConcessionCombo[]> =>
    apiClient.post<ConcessionCombo[]>('/api/v1/concessions/recommend', { genre, partySize }),

  quote: (
    payload: { items: ConcessionCartLine[]; discountType?: ConcessionDiscount },
    signal?: AbortSignal
  ): Promise<ConcessionQuote> =>
    apiClient.post<ConcessionQuote>('/api/v1/concessions/quote', payload, { signal }),

  /** Charges the payment method and sends the order to the kitchen in one server-side operation. */
  placeOrder: (payload: PlaceConcessionOrderRequest, idempotencyKey: string): Promise<ConcessionOrder> =>
    apiClient.post<ConcessionOrder>('/api/v1/concessions/order', payload, {
      headers: idempotencyHeader(idempotencyKey),
    }),

  updateOrderStatus: (orderId: string, status: string): Promise<ConcessionOrder> =>
    apiClient.post<ConcessionOrder>(`/api/v1/concessions/orders/${encodeURIComponent(orderId)}/status`, { status }),

  saveItem: (item: Partial<ConcessionItem>): Promise<ConcessionItem> =>
    apiClient.post<ConcessionItem>('/api/v1/concessions/items', item),

  toggleStock: (id: string, inStock: boolean): Promise<ConcessionItem> =>
    apiClient.patch<ConcessionItem>(`/api/v1/concessions/items/${encodeURIComponent(id)}/stock`, { inStock }),

  deleteItem: (id: string): Promise<void> =>
    apiClient.delete<void>(`/api/v1/concessions/items/${encodeURIComponent(id)}`),
};
