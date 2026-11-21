package com.skills.ai.agent;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/**
 * Concrete implementation of the Autonomous Yield & Intelligence Agent.
 * Adheres strictly to SOLID principles and Externalized Prompt Templates:
 * - Prompts are loaded from external resource files (`src/main/resources/prompts/*.st`)
 * - Multi-model execution (Groq LPU / Gemini Flash) and timeouts are isolated from domain logic.
 */
@Slf4j
@Service
public class YieldIntelligenceServiceImpl implements YieldIntelligenceService {

    private final Resource yieldRecommendationsResource;
    private final Resource executiveBriefingResource;
    private final ChatClient geminiChatClient;
    private final ChatClient groqChatClient;
    private final ObjectMapper objectMapper;

    public YieldIntelligenceServiceImpl(
            @Value("classpath:prompts/yield-recommendations.st") Resource yieldRecommendationsResource,
            @Value("classpath:prompts/executive-briefing.st") Resource executiveBriefingResource,
            @Autowired(required = false) @Qualifier("geminiChatClient") ChatClient geminiChatClient,
            @Autowired(required = false) @Qualifier("groqChatClient") ChatClient groqChatClient,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.yieldRecommendationsResource = yieldRecommendationsResource;
        this.executiveBriefingResource = executiveBriefingResource;
        this.geminiChatClient = geminiChatClient;
        this.groqChatClient = groqChatClient;
        this.objectMapper = (objectMapper != null) ? objectMapper : JsonUtils.getMapper();
    }

    @Override
    public List<Map<String, Object>> generateRecommendations(YieldIntelligenceContext context) {
        double gross = context.grossRevenue();
        double occ = context.circuitOccupancy();
        double fnbGross = context.concessionsRevenue();
        double attach = context.fnbAttachRate();
        String topTitles = (context.topSellingTitles() != null && !context.topSellingTitles().isBlank())
                ? context.topSellingTitles()
                : "Curated Theatrical Features";
        String topGenre = (context.leadingGenre() != null && !context.leadingGenre().isBlank())
                ? context.leadingGenre()
                : "Sci-Fi";

        String prompt;
        try {
            PromptTemplate template = new PromptTemplate(yieldRecommendationsResource);
            prompt = template.render(Map.of(
                    "grossRevenue", String.format("%,.0f", gross),
                    "occupancy", String.format("%.1f", occ),
                    "concessionsRevenue", String.format("%,.0f", fnbGross),
                    "attachRate", String.format("%.1f", attach),
                    "topTitles", topTitles,
                    "leadingGenre", topGenre
            ));
        } catch (Exception e) {
            log.warn("Failed to render yield recommendations prompt from template resource: {}", e.getMessage());
            prompt = String.format(
                    "You are CineMind's Autonomous Yield & Intelligence Agent in the Multi-Agent Swarm. " +
                    "Analyze our live cinema metrics: Gross Revenue: $%,.0f, Occupancy: %.1f%%, Concessions: $%,.0f (Attach: %.1f%%), " +
                    "Top Capacity Drivers: %s, Leading Genre: %s. " +
                    "Generate exactly 4 sharp, actionable operational directives tailored to this real-world performance. " +
                    "Return ONLY a valid JSON array of 4 objects with keys: " +
                    "\"id\", \"type\", \"title\", \"severity\", \"projectedLift\", \"recommendedAction\", \"description\".",
                    gross, occ, fnbGross, attach, topTitles, topGenre
            );
        }

        List<Map<String, Object>> recommendations = null;
        try {
            final String finalPrompt = prompt;
            CompletableFuture<String> future = CompletableFuture.supplyAsync(() -> {
                try {
                    ChatClient client = groqChatClient != null ? groqChatClient : geminiChatClient;
                    if (client != null) {
                        return client.prompt(finalPrompt).call().content();
                    }
                } catch (Exception e) {
                    log.warn("AI recommendation agent LLM call failed: {}", e.getMessage());
                }
                return null;
            });

            String response = future.get(3500, TimeUnit.MILLISECONDS);
            if (response != null && !response.isBlank()) {
                String cleanJson = response.trim();
                if (cleanJson.contains("[") && cleanJson.contains("]")) {
                    cleanJson = cleanJson.substring(cleanJson.indexOf("["), cleanJson.lastIndexOf("]") + 1);
                    List<Map<String, Object>> parsed = objectMapper.readValue(cleanJson, new TypeReference<>() {});
                    if (parsed != null && !parsed.isEmpty()) {
                        recommendations = parsed;
                        log.info("Successfully formulated {} dynamic AI recommendations via Autonomous Yield Agent", parsed.size());
                    }
                }
            }
        } catch (Exception e) {
            log.info("AI recommendation agent fast fallback activated: {}", e.getMessage());
        }

        // Deterministic heuristic fallback if LLM is unavailable or times out
        if (recommendations == null || recommendations.isEmpty()) {
            double projectedSurgeLift = Math.max(500.0, Math.round(gross * 0.12));
            double dynamicScreenLift = Math.max(300.0, Math.round(gross * 0.065));
            recommendations = List.of(
                    Map.of(
                            "id", "rec-surge-01",
                            "type", "DYNAMIC_PRICING",
                            "title", "Prime-Time Surge Pricing Trigger",
                            "severity", occ >= 85.0 ? "HIGH" : "MEDIUM",
                            "projectedLift", String.format("+$%,.0f incremental gross", projectedSurgeLift),
                            "description", "IMAX and 70mm evening screenings are pacing at " + Math.round(occ) + "% circuit occupancy. Applying dynamic surge captures yield without dampening attendance.",
                            "recommendedAction", "Apply +$2.50 Surge"
                    ),
                    Map.of(
                            "id", "rec-fnb-02",
                            "type", "SUPPLY_CHAIN_FORECAST",
                            "title", "Gourmet Concessions Restock Warning",
                            "severity", attach >= 100.0 ? "HIGH" : "MEDIUM",
                            "projectedLift", "Zero stock-out risk",
                            "description", "Weekend screenings correlate with high attach rate (" + Math.round(attach) + "%). Restock gourmet concessions inventory to sustain attachment pacing.",
                            "recommendedAction", "Auto-Generate Supplier PO"
                    ),
                    Map.of(
                            "id", "rec-screen-03",
                            "type", "PROGRAMMING_OPTIMIZATION",
                            "title", "Auditorium Yield Rebalance",
                            "severity", "MEDIUM",
                            "projectedLift", String.format("+$%,.0f box office lift", dynamicScreenLift),
                            "description", "Rebalance lower-occupancy auditoriums to " + topTitles + " high-demand screenings.",
                            "recommendedAction", "Reallocate Screen 3"
                    ),
                    Map.of(
                            "id", "rec-churn-04",
                            "type", "AUDIENCE_RETARGETING",
                            "title", "VIP Member Re-engagement Campaign",
                            "severity", "LOW",
                            "projectedLift", "High retention multiplier",
                            "description", "Trigger personalized AI discount invitations to CineMind loyalty members for upcoming advance screenings.",
                            "recommendedAction", "Launch Retargeting Push"
                    )
            );
        }

        return recommendations;
    }

    @Override
    public String generateExecutiveBriefing(YieldIntelligenceContext context) {
        double gross = context.grossRevenue();
        double occ = context.circuitOccupancy();
        double fnbGross = context.concessionsRevenue();
        double attach = context.fnbAttachRate();
        String topTitles = (context.topSellingTitles() != null && !context.topSellingTitles().isBlank())
                ? context.topSellingTitles()
                : "Curated Theatrical Features";

        String prompt;
        try {
            PromptTemplate template = new PromptTemplate(executiveBriefingResource);
            prompt = template.render(Map.of(
                    "grossRevenue", String.format("%,.0f", gross),
                    "occupancy", String.format("%.1f", occ),
                    "concessionsRevenue", String.format("%,.0f", fnbGross),
                    "attachRate", String.format("%.1f", attach),
                    "topTitles", topTitles
            ));
        } catch (Exception e) {
            log.warn("Failed to render executive briefing prompt from template resource: {}", e.getMessage());
            prompt = String.format(
                    "You are CineMind's Chief Operations & AI Strategy Officer. " +
                    "Write a sharp, high-level Executive Morning Briefing (3 short bullet points + 1 strategic takeaway) " +
                    "for our cinema circuit: Weekly Revenue: $%,.0f, Occupancy: %.1f%%, F&B Concessions: $%,.0f (Attach: %.1f%%). " +
                    "Top capacity drivers: %s. " +
                    "Highlight key upcoming opportunities and supply chain recommendations.",
                    gross, occ, fnbGross, attach, topTitles
            );
        }

        try {
            final String finalPrompt = prompt;
            CompletableFuture<String> future = CompletableFuture.supplyAsync(() -> {
                try {
                    ChatClient client = groqChatClient != null ? groqChatClient : geminiChatClient;
                    if (client != null) {
                        return client.prompt(finalPrompt).call().content();
                    }
                } catch (Exception e) {
                    log.warn("Executive briefing LLM call failed: {}", e.getMessage());
                }
                return null;
            });

            String response = future.get(3500, TimeUnit.MILLISECONDS);
            if (response != null && !response.isBlank()) {
                return response;
            }
        } catch (Exception e) {
            log.info("Executive briefing fast fallback activated: {}", e.getMessage());
        }

        double surgeLift = Math.max(450.0, Math.round(gross * 0.12));
        String surgeLiftStr = String.format("+$%,.0f", surgeLift);

        return String.format(
                "### 📊 CineMind Executive Operations Briefing\n\n" +
                "- **Topline Acceleration**: Weekly gross reached **$%,.0f** with circuit-wide occupancy at **%.1f%%**, propelled by continuous screenings of *%s*.\n" +
                "- **Sensory F&B Studio**: Concessions generated **$%,.0f** with a **%.1f%% attach rate**, driven by culinary pairings.\n" +
                "- **Dynamic Yield Optimization**: High-demand screenings allow dynamic yield adjustment (+ $2.50), capturing an estimated **%s** incremental lift.\n\n" +
                "> **Strategic Takeaway**: Optimize auditorium scheduling for *%s* and maintain adequate concessions inventory before peak weekend showtimes.",
                gross, occ, topTitles, fnbGross, attach, surgeLiftStr, topTitles
        );
    }
}
