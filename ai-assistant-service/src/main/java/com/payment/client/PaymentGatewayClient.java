package com.payment.client;

import com.payment.dto.PaymentResponse;

import java.math.BigDecimal;

public interface PaymentGatewayClient {

    PaymentResponse processPayment(String orderReference, BigDecimal amount);

    void refundPayment(String transactionId, BigDecimal amount);

    void setSimulateFailure(boolean simulate);

    boolean isSimulateFailure();
}
