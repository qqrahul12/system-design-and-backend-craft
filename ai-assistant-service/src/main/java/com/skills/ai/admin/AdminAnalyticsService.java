package com.skills.ai.admin;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.agent.YieldIntelligenceContext;
import com.skills.ai.agent.YieldIntelligenceService;
import com.skills.ai.cache.RedisCache;
import com.skills.ai.movie.Movie;
import com.skills.ai.movie.MovieCatalogService;
import com.skills.ai.util.JsonUtils;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** The executive dashboard. Figures come from {@link SalesMetrics}; the model only comments on them. */
@Service
public class AdminAnalyticsService {

    private static final String DASHBOARD_KEY = "cinemind:analytics:dashboard:v2";
    private static final String BRIEFING_KEY = "cinemind:analytics:briefing:v2";
    private static final Duration TTL = Duration.ofMinutes(5);

    private final SalesMetrics metrics;
    private final MovieCatalogService movies;
    private final CinemaInsightsService insights;
    private final YieldIntelligenceService advisor;
    private final RedisCache cache;

    public AdminAnalyticsService(SalesMetrics metrics, MovieCatalogService movies, CinemaInsightsService insights,
                                 YieldIntelligenceService advisor, StringRedisTemplate redis) {
        this.metrics = metrics;
        this.movies = movies;
        this.insights = insights;
        this.advisor = advisor;
        this.cache = RedisCache.of(redis);
    }

    public Map<String, Object> getDashboardAnalytics() {
        return cached(DASHBOARD_KEY, this::dashboard);
    }

    public Map<String, Object> getStructuredExecutiveBriefing() {
        return cached(BRIEFING_KEY, this::briefing);
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> forceRegenerateAiRecommendations() {
        cache.evict(DASHBOARD_KEY, BRIEFING_KEY);
        return (List<Map<String, Object>>) getDashboardAnalytics().get("aiRecommendations");
    }

    private Map<String, Object> cached(String key, Supplier<Map<String, Object>> compute) {
        return cache.getAndDeserialize(key, raw -> JsonUtils.getMapper().readValue(raw, new TypeReference<Map<String, Object>>() {}))
                .orElseGet(() -> {
                    Map<String, Object> fresh = compute.get();
                    cache.serializeAndSet(key, fresh, JsonUtils::toJson, TTL);
                    return fresh;
                });
    }

    private Map<String, Object> dashboard() {
        SalesMetrics.Totals totals = metrics.totals();
        List<Movie> catalog = movies.getAllMovies(null, null, null);

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("totalGrossRevenue", totals.revenue());
        kpis.put("grossChangePct", metrics.revenueChangePct());
        kpis.put("totalTicketsSold", totals.seatsSold());
        kpis.put("ticketsChangePct", metrics.seatsChangePct());
        kpis.put("avgTicketPrice", totals.averageSeatPrice() == null ? 0 : totals.averageSeatPrice());
        kpis.put("circuitOccupancyRate", totals.occupancyPct());
        kpis.put("concessionsRevenue", totals.foodRevenue());
        kpis.put("fnbAttachRate", totals.foodOrdersPer100Seats() == null ? 0 : totals.foodOrdersPer100Seats());
        kpis.put("nowShowingCount", catalog.stream().filter(m -> "NOW_SHOWING".equalsIgnoreCase(m.getStatus())).count());
        kpis.put("totalCatalogCount", catalog.size());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("kpis", kpis);
        result.put("dailyRevenue", metrics.daily());
        result.put("genreTrends", metrics.genres());
        result.put("publicInsights", insights.calculateMarketInsights());
        result.put("aiRecommendations", totals.seatsSold() == 0 ? List.of() : advisor.generateRecommendations(context(totals)));
        result.put("generatedAt", Instant.now().toString());
        return result;
    }

    private Map<String, Object> briefing() {
        SalesMetrics.Totals totals = metrics.totals();
        String best = String.join(" and ", metrics.bestSellers(2));
        Double change = metrics.revenueChangePct();

        List<Map<String, Object>> highlights = new ArrayList<>();
        highlights.add(highlight("Revenue", "Total sales", "$" + totals.revenue(),
                change == null ? "No earlier week to compare with." : change + "% against the week before.",
                change != null && change > 0 ? "positive" : "neutral"));
        highlights.add(highlight("Seats", "Seats sold", String.valueOf(totals.seatsSold()),
                totals.occupancyPct() + "% of the seats in showings with sales." + (best.isEmpty() ? "" : " Best sellers: " + best + "."), "neutral"));
        highlights.add(highlight("Food and drinks", "Food sales", "$" + totals.foodRevenue(), totals.foodOrders() + " orders.", "neutral"));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("title", "CineMind Operations Briefing");
        result.put("briefing", totals.seatsSold() == 0 ? "No tickets have been sold yet." : advisor.generateExecutiveBriefing(context(totals)));
        result.put("highlights", highlights);
        result.put("strategicTakeaway", best.isEmpty() ? "No tickets have been sold yet." : best + " sold the most seats.");
        result.put("generatedAt", Instant.now().toString());
        return result;
    }

    private YieldIntelligenceContext context(SalesMetrics.Totals t) {
        List<Map<String, Object>> genres = metrics.genres();
        return new YieldIntelligenceContext(t.revenue().doubleValue(), t.occupancyPct(), t.foodRevenue().doubleValue(),
                t.foodOrdersPer100Seats() == null ? 0 : t.foodOrdersPer100Seats(), String.join(" and ", metrics.bestSellers(2)),
                genres.isEmpty() ? "none" : (String) genres.get(0).get("genre"), genres, Map.of());
    }

    private static Map<String, Object> highlight(String category, String headline, String metric, String detail, String trend) {
        return Map.of("category", category, "headline", headline, "metric", metric, "detail", detail, "trend", trend);
    }
}
