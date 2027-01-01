import type { Screening } from '@/lib/screening';
import { apiClient, idempotencyHeader } from './apiClient';

export interface Ticket {
  ticketId: string;
  movieTitle: string;
  showDate?: string | null;
  showTime: string;
  format: string;
  cinemaId?: string | null;
  auditorium: string;
  seats: string[];
  totalPaid: number;
  paymentMethod?: string | null;
  /** Null in staff lists: the code admits its bearer, so only the owner receives it */
  qrPayload: string | null;
  status: string;
  issuedAt: string;
  checkedInAt?: string | null;
}

export interface SeatLock extends Screening {
  lockToken: string;
  seats: string[];
  expiresAt: string;
}

export interface Seat {
  id: string;
  row: string;
  number: number;
  tier: string;
  /** Lower is a better view */
  viewRank: number;
}

export interface SeatTierInfo {
  name: string;
  shortName: string;
  price: number;
  description: string;
}

export interface AuditoriumSeatsData {
  movieTitle: string;
  showTime: string;
  totalSeats: number;
  seats: Seat[];
  /** The best free pair when the map was read */
  bestSeats: string[];
  occupiedSeats: string[];
  lockedSeats: string[];
  tierCatalog: Record<string, SeatTierInfo>;
}

export interface SeatTier {
  id: string;
  name: string;
  shortName: string;
  description: string;
  /** Before any format surcharge */
  basePrice: number;
}

export interface SeatEvent extends Partial<Screening> {
  event: 'LOCK_ACQUIRED' | 'LOCK_RELEASED' | 'ALL_LOCKS_RELEASED' | 'TICKET_ISSUED' | 'TICKET_CANCELLED';
  seats?: string[];
}

export interface TicketQuote {
  items: { tier: string; name: string; count: number; unitPrice: number; subtotal: number }[];
  subtotal: number;
  discount: number;
  total: number;
  appliedPromos: string[];
  rejectedReasons: string[];
}

export type CheckoutPaymentMethod = 'WALLET' | 'CARD';

export interface IssueTicketRequest extends Screening {
  auditorium?: string;
  seats: string[];
  promoCode?: string;
  paymentMethod: CheckoutPaymentMethod;
  lockToken?: string;
}

export interface GateValidationResult {
  valid: boolean;
  code?: string;
  message: string;
  ticket?: Ticket | null;
}

export interface CancelTicketResult {
  success: boolean;
  message: string;
  refundedAmount: number;
  refundMethod: string;
}

/** Server-Sent Events carrying a SeatEvent under the event name `seat-update`. */
export const SEAT_EVENTS_PATH = '/api/v1/tickets/seats/stream';

export const ticketService = {
  /** The caller's own tickets, or every ticket with scope 'all' (staff only). */
  getTickets: (scope?: 'all'): Promise<Ticket[]> =>
    apiClient.get<Ticket[]>(`/api/v1/tickets${scope ? '?scope=all' : ''}`),

  getAuditoriumSeats: (screening: Screening, signal?: AbortSignal): Promise<AuditoriumSeatsData> => {
    const params = new URLSearchParams({
      movie: screening.movieTitle,
      showtime: screening.showTime,
      format: screening.format,
      cinemaId: screening.cinemaId,
      date: screening.showDate,
    });
    return apiClient.get<AuditoriumSeatsData>(`/api/v1/tickets/seats?${params.toString()}`, { signal });
  },

  getSeatPlan: (auditoriumId: string): Promise<{ seats: Seat[]; tiers: SeatTier[] }> =>
    apiClient.get(`/api/v1/tickets/seat-plan?${new URLSearchParams({ auditoriumId })}`),

  /** Holds the full selection; pass the previous token to replace that hold atomically. */
  lockSeats: (payload: Screening & { seats: string[]; replaceLockToken?: string }): Promise<SeatLock> =>
    apiClient.post<SeatLock>('/api/v1/tickets/lock', payload),

  unlockSeats: (lockToken: string): Promise<unknown> =>
    apiClient.post<unknown>('/api/v1/tickets/unlock', { lockToken }),

  releaseAllLocks: (): Promise<{ released: number }> =>
    apiClient.post<{ released: number }>('/api/v1/tickets/locks/release-all'),

  quote: (
    payload: Screening & { seats: string[]; promoCode?: string },
    signal?: AbortSignal
  ): Promise<TicketQuote> => apiClient.post<TicketQuote>('/api/v1/tickets/quote', payload, { signal }),

  /** Charges the payment method and issues the pass in one server-side operation. */
  issueTicket: (payload: IssueTicketRequest, idempotencyKey: string): Promise<Ticket> =>
    apiClient.post<Ticket>('/api/v1/tickets/issue', payload, { headers: idempotencyHeader(idempotencyKey) }),

  validateTicket: (ticketId: string, qrToken: string): Promise<GateValidationResult> =>
    apiClient.post<GateValidationResult>('/api/v1/tickets/validate', { ticketId, qrToken }),

  cancelTicket: (ticketId: string): Promise<CancelTicketResult> =>
    apiClient.delete<CancelTicketResult>(`/api/v1/tickets/${encodeURIComponent(ticketId)}`, { retry: false }),
};
