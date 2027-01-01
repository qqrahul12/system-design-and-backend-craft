package com.skills.ai.patterns.strategy;

import org.springframework.core.Ordered;

import java.math.BigDecimal;

/** Strategy pattern: how much a screening format multiplies the seat's base price. */
public interface PricingStrategy extends Ordered {

    boolean supports(String format);

    BigDecimal multiplier();
}
