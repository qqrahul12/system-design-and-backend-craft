package com.skills.ai.promo.evaluators;

import com.skills.ai.promo.PromoAstNode;
import com.skills.ai.promo.PromoConditionEvaluator;
import com.skills.ai.promo.PromoEvaluationRequest;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Leaf evaluator checking minimum seat count threshold (SEAT_COUNT_GTE).
 */
@Component
public class SeatCountGteEvaluator implements PromoConditionEvaluator {

    @Override
    public boolean supports(String operator) {
        return "SEAT_COUNT_GTE".equalsIgnoreCase(operator);
    }

    @Override
    public boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace) {
        int threshold = (node.value() instanceof Number n) ? n.intValue() : Integer.parseInt(String.valueOf(node.value()));
        boolean passed = context.seatCount() >= threshold;
        trace.add(String.format("SEAT_COUNT_GTE(%d): seats=%d -> %s", threshold, context.seatCount(), passed ? "PASS" : "FAIL"));
        return passed;
    }
}
