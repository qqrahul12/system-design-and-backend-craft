package com.skills.ai.patterns.strategy;

import org.springframework.core.Ordered;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** Every other format sells at the base price. */
@Component
public class StandardCatalogPricingStrategy implements PricingStrategy {

    @Override
    public boolean supports(String format) {
        return true;
    }

    @Override
    public BigDecimal multiplier() {
        return BigDecimal.ONE;
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }
}
