package com.skills.ai.agent;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.util.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

/** Asks the model for advice on measured figures. When it is unavailable there is no advice, not made-up advice. */
@Slf4j
@Service
public class YieldIntelligenceServiceImpl implements YieldIntelligenceService {

    private final Resource recommendationsPrompt;
    private final Resource briefingPrompt;
    private final ChatClient chat;

    public YieldIntelligenceServiceImpl(@Value("classpath:prompts/yield-recommendations.st") Resource recommendationsPrompt,
                                        @Value("classpath:prompts/executive-briefing.st") Resource briefingPrompt,
                                        @Qualifier("groqChatClient") ChatClient chat) {
        this.recommendationsPrompt = recommendationsPrompt;
        this.briefingPrompt = briefingPrompt;
        this.chat = chat;
    }

    @Override
    public List<Map<String, Object>> generateRecommendations(YieldIntelligenceContext context) {
        return ask(recommendationsPrompt, context).map(text -> {
            int from = text.indexOf('['), to = text.lastIndexOf(']');
            return from < 0 || to < from ? null
                    : JsonUtils.fromJson(text.substring(from, to + 1), new TypeReference<List<Map<String, Object>>>() {});
        }).orElse(List.of());
    }

    @Override
    public String generateExecutiveBriefing(YieldIntelligenceContext c) {
        return ask(briefingPrompt, c).orElseGet(() -> String.format(
                "- Revenue: **$%,.2f**\n- Occupancy of showings with sales: **%.1f%%**\n- Food and drinks: **$%,.2f**\n- Best sellers: %s\n\n"
                        + "The AI commentary is unavailable right now.",
                c.grossRevenue(), c.circuitOccupancy(), c.concessionsRevenue(), c.topSellingTitles()));
    }

    private Optional<String> ask(Resource template, YieldIntelligenceContext c) {
        String prompt = new PromptTemplate(template).render(Map.of(
                "grossRevenue", String.format("%,.0f", c.grossRevenue()),
                "occupancy", String.format("%.1f", c.circuitOccupancy()),
                "concessionsRevenue", String.format("%,.0f", c.concessionsRevenue()),
                "attachRate", String.format("%.1f", c.fnbAttachRate()),
                "topTitles", c.topSellingTitles(),
                "leadingGenre", c.leadingGenre()));
        try {
            return Optional.ofNullable(CompletableFuture.supplyAsync(() -> chat.prompt().user(prompt).call().content())
                    .get(8, TimeUnit.SECONDS)).filter(s -> !s.isBlank());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("Advice model unavailable: {}", e.getMessage());
            return Optional.empty();
        }
    }
}
