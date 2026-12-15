package com.skills.ai.promo;

import java.util.List;

/**
 * Composite AST node representing either a logical combinator (AND, OR, NOT)
 * or a leaf condition predicate (SEAT_COUNT_GTE, FORMAT_IN, MIN_SUBTOTAL, ROLE_IN).
 */
public record PromoAstNode(
        String operator,
        Object value,
        List<PromoAstNode> children
) {
    public boolean isLogical() {
        if (operator == null) return false;
        String upper = operator.toUpperCase();
        return "AND".equals(upper) || "OR".equals(upper) || "NOT".equals(upper);
    }
}
