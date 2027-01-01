package com.booking.dto;

public enum BookingStatus {
    /** Not settled: the charge may or may not have gone through. The seat stays with the user. */
    PENDING,
    CONFIRMED,
    FAILED
}
