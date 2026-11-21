package com.skills.ai.agent;

import java.util.List;
import java.util.Map;

/**
 * Immutable context object carrying live operational and box-office metrics
 * used by the Yield Intelligence Agent to formulate directives and briefings.
 */
public record YieldIntelligenceContext(
        double grossRevenue,
        double circuitOccupancy,
        double concessionsRevenue,
        double fnbAttachRate,
        String topSellingTitles,
        String leadingGenre,
        List<Map<String, Object>> genreTrends,
        Map<String, Object> publicInsights
) {}
