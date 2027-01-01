package com.payment.dto;

public enum PaymentStatus {
    CAPTURED,
    /** The gateway refused the charge. Final for this idempotency key. */
    DECLINED,
    /** The gateway could not be used. Not recorded, so the same key can be retried. */
    UNAVAILABLE
}
