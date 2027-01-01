package com.skills.ai.patterns.strategy;

import com.skills.ai.remoteconfig.RemoteConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Locale;

/** IMAX uses the surge multiplier that administrators set in remote config. */
@Component
@RequiredArgsConstructor
public class ImaxLargeFormatStrategy implements PricingStrategy {

    private final RemoteConfigService config;

    @Override
    public boolean supports(String format) {
        return format.toUpperCase(Locale.ROOT).contains("IMAX");
    }

    @Override
    public BigDecimal multiplier() {
        return config.getBoolean("features.dynamic_pricing", true)
                ? BigDecimal.valueOf(config.getDouble("pricing.surge_multiplier", 1.15))
                : BigDecimal.ONE;
    }

    @Override
    public int getOrder() {
        return 10;
    }
}
