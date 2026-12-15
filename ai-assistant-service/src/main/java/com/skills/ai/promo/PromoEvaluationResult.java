package com.skills.ai.promo;

import java.util.List;

/**
 * Deterministic promotion evaluation result including applied codes, AST trace, and discount totals.
 */
public record PromoEvaluationResult(
        boolean valid,
        List<String> appliedPromos,
        List<String> rejectedReasons,
        double originalSubtotal,
        double discountAmount,
        double finalTotal,
        List<String> astTrace
) {}
