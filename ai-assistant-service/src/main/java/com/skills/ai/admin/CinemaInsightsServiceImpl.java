package com.skills.ai.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** CineMind's own sales in the shape the dashboard reads. There is no source of national figures, so none are given. */
@Service
@RequiredArgsConstructor
public class CinemaInsightsServiceImpl implements CinemaInsightsService {

    private final SalesMetrics metrics;

    @Override
    public Map<String, Object> calculateMarketInsights() {
        SalesMetrics.Totals totals = metrics.totals();
        List<Map<String, Object>> genres = metrics.genres();
        List<String> best = metrics.bestSellers(2);

        Map<String, Object> benchmarks = new LinkedHashMap<>();
        benchmarks.put("avgTicketPrice", totals.averageSeatPrice());
        benchmarks.put("concessionAttachRate", totals.foodOrdersPer100Seats());
        Map<String, Object> sentiment = new LinkedHashMap<>();
        sentiment.put("sentimentIndex", genres.isEmpty() ? null : SalesMetrics.round(
                genres.stream().mapToDouble(g -> (Double) g.get("sentiment")).average().orElse(0), 1));
        sentiment.put("keyAudienceTakeaway", best.isEmpty() ? "No tickets have been sold yet." : "Best sellers: " + String.join(", ", best) + ".");

        Map<String, Object> insights = new LinkedHashMap<>();
        insights.put("source", "CineMind sales records");
        insights.put("verifiedAt", Instant.now().toString());
        insights.put("nationalIndustryBenchmarks", benchmarks);
        insights.put("macroAudienceSentiment", sentiment);
        insights.put("publicGenreTrends", genres);
        return insights;
    }

    @Override
    public String formatInsightsAsText(Map<String, Object> insights) {
        Map<?, ?> benchmarks = (Map<?, ?>) insights.get("nationalIndustryBenchmarks");
        Map<?, ?> sentiment = (Map<?, ?>) insights.get("macroAudienceSentiment");
        if (benchmarks.get("avgTicketPrice") == null) return "No tickets have been sold yet.";
        return "CineMind sales:\n- Average price per seat: $" + benchmarks.get("avgTicketPrice")
                + "\n- Food orders per 100 seats: " + benchmarks.get("concessionAttachRate") + "\n- " + sentiment.get("keyAudienceTakeaway");
    }
}
