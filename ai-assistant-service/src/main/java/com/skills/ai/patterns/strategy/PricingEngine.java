package com.skills.ai.patterns.strategy;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;

/** The only place a seat price is calculated. */
@Service
public class PricingEngine {

    private final List<PricingStrategy> strategies;

    public PricingEngine(List<PricingStrategy> strategies) {
        this.strategies = strategies.stream().sorted(Comparator.comparingInt(PricingStrategy::getOrder)).toList();
    }

    public BigDecimal seatPrice(BigDecimal basePrice, String format) {
        PricingStrategy strategy = strategies.stream().filter(s -> s.supports(format)).findFirst().orElseThrow();
        return basePrice.multiply(strategy.multiplier()).setScale(2, RoundingMode.HALF_UP);
    }
}
