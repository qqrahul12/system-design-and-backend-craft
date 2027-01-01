package com.skills.ai.concessions;

import java.math.BigDecimal;
import java.util.List;

/**
 * Curated F&B pairing combo with bundled discount and AI rationale.
 */
public record ConcessionCombo(
        String id,
        String name,
        List<ConcessionItem> items,
        BigDecimal originalPrice,
        BigDecimal comboPrice,
        BigDecimal savings,
        String aiRationale,
        String matchedGenre
) {}
