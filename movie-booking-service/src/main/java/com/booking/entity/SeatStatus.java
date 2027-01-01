package com.booking.entity;

public enum SeatStatus {
    AVAILABLE,
    /** Held for one user until the hold expires. */
    RESERVED,
    /** A charge was started and its outcome is not known yet. Never expires: the user may have paid. */
    PAYMENT_PENDING,
    BOOKED
}
