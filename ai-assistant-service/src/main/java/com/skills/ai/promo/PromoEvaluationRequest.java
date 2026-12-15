package com.skills.ai.promo;

/**
 * Input context evaluated against promotion AST rules.
 */
public record PromoEvaluationRequest(
        String movieFormat,
        int seatCount,
        double subtotal,
        String promoCode,
        String userRole
) {}
