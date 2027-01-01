package com.payment.client;

import com.payment.dto.PaymentResponse;

import java.math.BigDecimal;

/** Adapter to one payment provider. */
public interface PaymentGatewayClient {

    PaymentResponse processPayment(String bookingId, BigDecimal amount);
}
