package com.skills.ai.promo.evaluators;

import com.skills.ai.promo.PromoAstNode;
import com.skills.ai.promo.PromoConditionEvaluator;
import com.skills.ai.promo.PromoEvaluationRequest;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * Leaf evaluator checking theatrical screen format membership (FORMAT_IN).
 */
@Component
public class FormatInEvaluator implements PromoConditionEvaluator {

    @Override
    public boolean supports(String operator) {
        return "FORMAT_IN".equalsIgnoreCase(operator);
    }

    @Override
    public boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace) {
        String actualFormat = context.movieFormat() != null ? context.movieFormat().toUpperCase(Locale.ROOT) : "";
        boolean passed = false;
        if (node.value() instanceof Collection<?> allowed) {
            for (Object item : allowed) {
                String token = String.valueOf(item).toUpperCase(Locale.ROOT);
                if (!token.isBlank() && actualFormat.contains(token)) {
                    passed = true;
                    break;
                }
            }
        }
        trace.add(String.format("FORMAT_IN(%s): format='%s' -> %s", node.value(), context.movieFormat(), passed ? "PASS" : "FAIL"));
        return passed;
    }
}
