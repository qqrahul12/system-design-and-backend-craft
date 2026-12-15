package com.skills.ai.promo;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Evaluates eligible promotions via PromoAstRuleEngine and computes the best valid discount
 * respecting stackable vs. exclusive promo boundaries.
 */
@Service
public class PromoStackingResolver {

    private final PromoAstRuleEngine astRuleEngine;
    private final ObjectMapper objectMapper;

    public PromoStackingResolver(
            PromoAstRuleEngine astRuleEngine,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.astRuleEngine = astRuleEngine;
        this.objectMapper = objectMapper != null ? objectMapper : JsonUtils.getMapper();
    }

    public PromoEvaluationResult resolve(List<PromoDefinition> candidates, PromoEvaluationRequest request) {
        long subtotalCents = Math.max(0L, Math.round(request.subtotal() * 100.0));
        List<String> trace = new ArrayList<>();
        List<String> rejected = new ArrayList<>();

        if (subtotalCents == 0 || candidates == null || candidates.isEmpty()) {
            return new PromoEvaluationResult(false, List.of(), List.of("No eligible promotions"), request.subtotal(), 0.0, request.subtotal(), trace);
        }

        String requestedCode = request.promoCode() != null ? request.promoCode().trim().toUpperCase(Locale.ROOT) : "";
        List<PromoDefinition> qualified = new ArrayList<>();

        for (PromoDefinition promo : candidates) {
            if (!promo.active()) {
                rejected.add(promo.promoCode() + ": promotion inactive");
                continue;
            }
            if (promo.maxGlobalUses() != null && promo.usedCount() >= promo.maxGlobalUses()) {
                rejected.add(promo.promoCode() + ": redemption limit exhausted");
                continue;
            }
            PromoAstNode root = parseAst(promo.ruleAstJson());
            List<String> promoTrace = new ArrayList<>();
            boolean passed = astRuleEngine.evaluate(root, request, promoTrace);
            trace.add(promo.promoCode() + " => " + String.join(" | ", promoTrace));
            if (passed) {
                qualified.add(promo);
            } else {
                rejected.add(promo.promoCode() + ": AST conditions not met");
            }
        }

        if (qualified.isEmpty()) {
            double original = subtotalCents / 100.0;
            return new PromoEvaluationResult(
                    false,
                    List.of(),
                    rejected,
                    original,
                    0.0,
                    original,
                    trace
            );
        }

        // If user entered a specific promoCode, honor that promo + compatible stackable promos
        List<PromoDefinition> chosen;
        if (!requestedCode.isBlank()) {
            PromoDefinition primary = qualified.stream()
                    .filter(p -> p.promoCode().equalsIgnoreCase(requestedCode))
                    .findFirst()
                    .orElse(null);
            if (primary == null) {
                double original = subtotalCents / 100.0;
                return new PromoEvaluationResult(false, List.of(), rejected, original, 0.0, original, trace);
            }
            chosen = new ArrayList<>();
            chosen.add(primary);
            if (primary.stackable()) {
                qualified.stream()
                        .filter(p -> p.stackable() && !p.promoCode().equalsIgnoreCase(primary.promoCode()))
                        .forEach(chosen::add);
            }
        } else {
            // Auto-best-deal comparison: best exclusive promo vs. sum of stackable promos
            PromoDefinition bestExclusive = qualified.stream()
                    .filter(p -> !p.stackable())
                    .max(Comparator.comparingLong(p -> computeDiscountCents(p, subtotalCents)))
                    .orElse(null);
            long exclusiveSavings = bestExclusive != null ? computeDiscountCents(bestExclusive, subtotalCents) : 0L;

            List<PromoDefinition> stackables = qualified.stream().filter(PromoDefinition::stackable).toList();
            long stackableSavings = computeStackedDiscountCents(stackables, subtotalCents);

            chosen = (exclusiveSavings >= stackableSavings && bestExclusive != null)
                    ? List.of(bestExclusive)
                    : stackables;
        }

        long discountCents = computeStackedDiscountCents(chosen, subtotalCents);
        long finalCents = Math.max(0L, subtotalCents - discountCents);

        return new PromoEvaluationResult(
                !chosen.isEmpty(),
                chosen.stream().map(PromoDefinition::promoCode).toList(),
                rejected,
                subtotalCents / 100.0,
                discountCents / 100.0,
                finalCents / 100.0,
                trace
        );
    }

    private PromoAstNode parseAst(String astJson) {
        try {
            return objectMapper.readValue(astJson, PromoAstNode.class);
        } catch (Exception e) {
            return new PromoAstNode("UNPARSEABLE", astJson, List.of());
        }
    }

    private long computeStackedDiscountCents(List<PromoDefinition> promos, long subtotalCents) {
        long remaining = subtotalCents;
        long totalDiscount = 0L;
        for (PromoDefinition promo : promos) {
            long delta = computeDiscountCents(promo, remaining);
            delta = Math.min(delta, remaining);
            totalDiscount += delta;
            remaining -= delta;
        }
        return totalDiscount;
    }

    private long computeDiscountCents(PromoDefinition promo, long baseCents) {
        if ("PERCENT_OFF".equalsIgnoreCase(promo.actionType())) {
            return Math.round(baseCents * (promo.actionValue() / 100.0));
        }
        if ("FLAT_OFF".equalsIgnoreCase(promo.actionType())) {
            return Math.round(promo.actionValue() * 100.0);
        }
        return 0L;
    }
}
