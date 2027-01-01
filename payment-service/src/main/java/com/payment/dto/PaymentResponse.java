package com.payment.dto;

import java.math.BigDecimal;

public record PaymentResponse(
        PaymentStatus status,
        String transactionId,
        String bookingId,
        BigDecimal amount,
        String message,
        String provider
) {}
