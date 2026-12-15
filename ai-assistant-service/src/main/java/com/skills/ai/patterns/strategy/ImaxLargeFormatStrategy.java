package com.skills.ai.patterns.strategy;

import com.skills.ai.remoteconfig.RemoteConfigService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Strategy Pattern Concrete Strategy:
 * Applies Remote Config IMAX/Dolby uplift and optional dynamic peak surge.
 */
@Order(10)
@Component
public class ImaxLargeFormatStrategy implements PricingStrategy {

    private final RemoteConfigService remoteConfigService;

    public ImaxLargeFormatStrategy(@Autowired(required = false) RemoteConfigService remoteConfigService) {
        this.remoteConfigService = remoteConfigService;
    }

    @Override
    public boolean supports(String format) {
        return format != null && (format.toUpperCase().contains("IMAX") || format.toUpperCase().contains("DOLBY"));
    }

    @Override
    public double calculatePrice(double basePrice, String format, boolean isPeakSurge) {
        double uplift = (supports(format) && remoteConfigService != null)
                ? remoteConfigService.getDouble("pricing.imax_uplift", 5.00)
                : (supports(format) ? 5.00 : 0.0);
        boolean dynamicEnabled = remoteConfigService == null
                || remoteConfigService.getBoolean("features.dynamic_pricing", true);
        double surgeMult = (isPeakSurge && dynamicEnabled)
                ? (remoteConfigService != null ? remoteConfigService.getDouble("pricing.surge_multiplier", 1.15) : 1.15)
                : 1.0;
        return Math.round(((basePrice + uplift) * surgeMult) * 100.0) / 100.0;
    }

    @Override
    public String getStrategyName() {
        return "IMAX_LARGE_FORMAT_PREMIUM";
    }

    @Override
    public int getOrder() {
        return 10;
    }
}
