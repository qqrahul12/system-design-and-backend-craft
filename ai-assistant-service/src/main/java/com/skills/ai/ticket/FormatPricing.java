package com.skills.ai.ticket;

import com.skills.ai.remoteconfig.RemoteConfigService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** The only place a seat price is calculated. Surcharges are in the screening_formats table. */
@Component
@RequiredArgsConstructor
public class FormatPricing {

    private final JdbcTemplate jdbc;
    private final RemoteConfigService config;

    public BigDecimal multiplier(String format) {
        return jdbc.queryForObject("SELECT price_multiplier, follows_surge FROM screening_formats WHERE format = ?", (rs, i) -> {
            BigDecimal own = rs.getBigDecimal("price_multiplier");
            if (!rs.getBoolean("follows_surge")) return own;
            return config.getBoolean("features.dynamic_pricing", true)
                    ? BigDecimal.valueOf(config.getDouble("pricing.surge_multiplier", own.doubleValue()))
                    : BigDecimal.ONE;
        }, format);
    }

    BigDecimal seatPrice(BigDecimal basePrice, String format) {
        return basePrice.multiply(multiplier(format)).setScale(2, RoundingMode.HALF_UP);
    }
}
