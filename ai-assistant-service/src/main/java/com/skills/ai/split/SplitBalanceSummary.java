package com.skills.ai.split;

import java.math.BigDecimal;
import java.util.Map;

/** What a user is owed and owes across unsettled shares. */
public record SplitBalanceSummary(
        String userId,
        BigDecimal totalPaidForOthers,
        BigDecimal totalOwedToOthers,
        BigDecimal netBalance,
        Map<String, BigDecimal> balancesWithFriends
) {}
