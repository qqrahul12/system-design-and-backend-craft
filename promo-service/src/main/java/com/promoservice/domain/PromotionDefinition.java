package com.promoservice.domain;

import java.time.Instant;
import java.util.List;

/**
 * Interface representing a complete promotion campaign definition.
 */
public interface PromotionDefinition {

    String getPromotionId();

    String getTenantId();

    String getName();

    String getPromoType(); // "AUTOMATIC", "CODE_REQUIRED", "CONTRACT"

    String getCode(); // e.g. "SUMMER20" or null for automatic

    int getPriority();

    boolean isExclusive();

    String getStackingGroup(); // "ITEM_DISCOUNT", "CART_DISCOUNT", "SHIPPING"

    ConditionNode getConditionRoot();

    List<ActionDefinition> getActions();

    Instant getStartTime();

    Instant getEndTime();

    boolean isActive();

    /** Redemptions allowed in total; null means unlimited. */
    Integer getMaxRedemptions();

    /** Redemptions allowed per user or account; null means unlimited. */
    Integer getMaxRedemptionsPerActor();

    /** Switched on and inside its window. The start is inclusive, the end exclusive; either may be open. */
    default boolean isEffectiveAt(Instant now) {
        return isActive()
                && (getStartTime() == null || !now.isBefore(getStartTime()))
                && (getEndTime() == null || now.isBefore(getEndTime()));
    }
}
