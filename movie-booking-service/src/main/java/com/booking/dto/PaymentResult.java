package com.booking.dto;

public record PaymentResult(Status status, String transactionId, String reason) {

    public enum Status {
        CAPTURED,
        /** payment-service refused the charge; no money was taken. */
        DECLINED,
        /** Timeout, outage or open circuit: the outcome is unknown. Repeat with the same booking id to find out. */
        PENDING
    }
}
