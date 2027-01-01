package com.skills.ai.patterns.adapter;

import java.math.BigDecimal;

/** Adapter pattern: one interface over every way of paying. */
public interface PaymentGatewayAdapter {

    PaymentMethod method();

    /**
     * Takes the payment and returns the provider's reference.
     *
     * @throws com.skills.ai.web.ApiException 402 when the payment is declined
     */
    String charge(String userId, String orderReference, BigDecimal amount, String description);

    void refund(String userId, String paymentReference, BigDecimal amount, String reason);

    /** True when a database rollback does not undo the charge, so it must be refunded explicitly. */
    boolean external();
}
