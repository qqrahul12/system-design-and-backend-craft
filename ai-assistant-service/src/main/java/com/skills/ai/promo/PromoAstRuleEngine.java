package com.skills.ai.promo;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;

/**
 * Composite / Interpreter AST Rule Engine:
 * Recursively evaluates logical combinators (AND, OR, NOT) and dispatches leaf nodes
 * to Strategy PromoConditionEvaluator beans via supports() predicates (zero instanceof).
 */
@Service
public class PromoAstRuleEngine {

    private final List<PromoConditionEvaluator> evaluators;

    public PromoAstRuleEngine(List<PromoConditionEvaluator> evaluators) {
        this.evaluators = evaluators;
    }

    public boolean evaluate(PromoAstNode node, PromoEvaluationRequest context, List<String> trace) {
        if (node == null) {
            return true;
        }
        String op = node.operator() != null ? node.operator().toUpperCase(Locale.ROOT) : "";
        if (node.isLogical()) {
            List<PromoAstNode> children = node.children();
            return switch (op) {
                case "AND" -> {
                    if (children == null || children.isEmpty()) yield true;
                    for (PromoAstNode child : children) {
                        if (!evaluate(child, context, trace)) {
                            yield false;
                        }
                    }
                    yield true;
                }
                case "OR" -> {
                    if (children == null || children.isEmpty()) yield true;
                    for (PromoAstNode child : children) {
                        if (evaluate(child, context, trace)) {
                            yield true;
                        }
                    }
                    yield false;
                }
                case "NOT" -> children == null || children.isEmpty() || !evaluate(children.get(0), context, trace);
                default -> false;
            };
        }

        return evaluators.stream()
                .filter(e -> e.supports(op))
                .findFirst()
                .map(e -> e.evaluate(node, context, trace))
                .orElseGet(() -> {
                    trace.add("UNSUPPORTED_OPERATOR(" + op + ") -> FAIL");
                    return false;
                });
    }
}
