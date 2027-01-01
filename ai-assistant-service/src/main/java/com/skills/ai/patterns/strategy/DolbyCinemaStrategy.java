package com.skills.ai.patterns.strategy;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Locale;

@Component
public class DolbyCinemaStrategy implements PricingStrategy {

    private static final BigDecimal MULTIPLIER = new BigDecimal("1.05");

    @Override
    public boolean supports(String format) {
        return format.toUpperCase(Locale.ROOT).contains("DOLBY");
    }

    @Override
    public BigDecimal multiplier() {
        return MULTIPLIER;
    }

    @Override
    public int getOrder() {
        return 20;
    }
}
