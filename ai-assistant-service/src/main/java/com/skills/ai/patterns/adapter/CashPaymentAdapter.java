package com.skills.ai.patterns.adapter;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** Cash taken by staff at the counter: there is nothing to call, only a reference to record. */
@Component
public class CashPaymentAdapter implements PaymentGatewayAdapter {

    @Override
    public PaymentMethod method() {
        return PaymentMethod.CASH;
    }

    @Override
    public String charge(String userId, String orderReference, BigDecimal amount, String description) {
        return "CASH-" + orderReference;
    }

    @Override
    public void refund(String userId, String paymentReference, BigDecimal amount, String reason) {
        // Handed back at the counter.
    }

    @Override
    public boolean external() {
        return false;
    }
}
