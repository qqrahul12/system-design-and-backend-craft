package com.skills.ai.promo.evaluators;

import com.skills.ai.promo.PromoAstNode;
import com.skills.ai.promo.PromoConditionEvaluator;
import com.skills.ai.promo.PromoEvaluationRequest;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.List;
import java.util.Locale;

/**
 * Leaf evaluator checking authenticated user role eligibility (ROLE_IN).
 */
@Component
public class RoleInEvaluator implements PromoConditionEvaluator {

    @Override
    public boolean supports(String operator) {
        return "ROLE_IN".equalsIgnoreCase(operator);
    }

    @Override
    public boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace) {
        String role = context.userRole() != null ? context.userRole().toUpperCase(Locale.ROOT) : "ANONYMOUS";
        boolean passed = false;
        if (node.value() instanceof Collection<?> allowed) {
            for (Object item : allowed) {
                if (role.equalsIgnoreCase(String.valueOf(item))) {
                    passed = true;
                    break;
                }
            }
        }
        trace.add(String.format("ROLE_IN(%s): role='%s' -> %s", node.value(), role, passed ? "PASS" : "FAIL"));
        return passed;
    }
}
