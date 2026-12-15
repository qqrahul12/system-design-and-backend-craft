package com.skills.ai.promo.evaluators;

import com.skills.ai.promo.PromoAstNode;
import com.skills.ai.promo.PromoConditionEvaluator;
import com.skills.ai.promo.PromoEvaluationRequest;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Leaf evaluator checking minimum cart subtotal threshold (MIN_SUBTOTAL).
 */
@Component
public class MinSubtotalEvaluator implements PromoConditionEvaluator {

    @Override
    public boolean supports(String operator) {
        return "MIN_SUBTOTAL".equalsIgnoreCase(operator);
    }

    @Override
    public boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace) {
        double threshold = (node.value() instanceof Number n) ? n.doubleValue() : Double.parseDouble(String.valueOf(node.value()));
        boolean passed = context.subtotal() >= threshold;
        trace.add(String.format("MIN_SUBTOTAL($%.2f): subtotal=$%.2f -> %s", threshold, context.subtotal(), passed ? "PASS" : "FAIL"));
        return passed;
    }
}
