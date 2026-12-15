package com.skills.ai.patterns.strategy;

import com.skills.ai.remoteconfig.RemoteConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Strategy Pattern Concrete Strategy:
 * Applies standard catalog pricing with Remote Config dynamic surge support.
 */
@Order(Ordered.LOWEST_PRECEDENCE)
@Component
public class StandardCatalogPricingStrategy implements PricingStrategy {

    private final RemoteConfigService remoteConfigService;

    public StandardCatalogPricingStrategy(@Autowired(required = false) RemoteConfigService remoteConfigService) {
        this.remoteConfigService = remoteConfigService;
    }

    @Override
    public boolean supports(String format) {
        return true;
    }

    @Override
    public double calculatePrice(double basePrice, String format, boolean isPeakSurge) {
        boolean dynamicEnabled = remoteConfigService == null
                || remoteConfigService.getBoolean("features.dynamic_pricing", true);
        double surgeMult = (isPeakSurge && dynamicEnabled)
                ? (remoteConfigService != null ? remoteConfigService.getDouble("pricing.surge_multiplier", 1.15) : 1.15)
                : 1.0;
        return Math.round((basePrice * surgeMult) * 100.0) / 100.0;
    }

    @Override
    public String getStrategyName() {
        return "STANDARD_CATALOG";
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }
}
