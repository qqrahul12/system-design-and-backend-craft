package com.promoservice.dto;

/**
 * Request payload for reserving a promo code. Limits are not part of it: they belong to the stored promotion.
 *
 * @param ttlSeconds optional; shortens the hold, but cannot extend it beyond the server's maximum
 */
public record ReservePromoRequest(
        String promoId,
        String actorId,
        Long ttlSeconds
) {}
