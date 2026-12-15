package com.skills.ai.promo;

import java.util.List;

/**
 * Strategy interface for leaf AST condition evaluation (OCP + LSP compliant).
 */
public interface PromoConditionEvaluator {

    boolean supports(String operator);

    boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace);
}
