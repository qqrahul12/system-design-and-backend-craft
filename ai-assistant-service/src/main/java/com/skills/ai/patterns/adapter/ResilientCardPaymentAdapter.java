package com.skills.ai.patterns.adapter;

import com.payment.client.PaymentGatewayClient;
import com.payment.dto.PaymentResponse;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** Card payments through the gateway client, which is a simulator: no real card is charged. */
@Component
@RequiredArgsConstructor
public class ResilientCardPaymentAdapter implements PaymentGatewayAdapter {

    private final PaymentGatewayClient gateway;

    @Override
    public PaymentMethod method() {
        return PaymentMethod.CARD;
    }

    @Override
    public String charge(String userId, String orderReference, BigDecimal amount, String description) {
        PaymentResponse response = gateway.processPayment(orderReference, amount);
        if (!response.success()) throw ApiException.paymentDeclined("The card payment did not go through. You were not charged.");
        return response.transactionId();
    }

    @Override
    public void refund(String userId, String paymentReference, BigDecimal amount, String reason) {
        gateway.refundPayment(paymentReference, amount);
    }

    @Override
    public boolean external() {
        return true;
    }

    public void setSimulateFailure(boolean simulate) {
        gateway.setSimulateFailure(simulate);
    }

    public boolean isSimulateFailure() {
        return gateway.isSimulateFailure();
    }
}
