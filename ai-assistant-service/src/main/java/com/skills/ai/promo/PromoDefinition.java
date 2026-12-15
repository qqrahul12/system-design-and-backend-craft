package com.skills.ai.promo;

import java.time.Instant;

/**
 * Authoritative promotion definition persisted in PostgreSQL `promotions` table.
 */
public record PromoDefinition(
        String promoCode,
        String title,
        String description,
        String ruleAstJson,
        String actionType,
        double actionValue,
        boolean stackable,
        String exclusiveGroup,
        Integer maxGlobalUses,
        int usedCount,
        boolean active,
        Instant createdAt
) {}
