package com.skills.ai.agent;

import java.util.List;
import java.util.Map;

/**
 * Service abstraction for CineMind's Autonomous Yield & Intelligence Agent persona.
 * Adheres strictly to Dependency Inversion (DIP) and Interface Segregation (ISP):
 * decuples analytics aggregation from LLM prompt engineering, model failover, and AI execution.
 */
public interface YieldIntelligenceService {

    /**
     * Formulates dynamic autonomous operational directives and yield recommendations
     * based on live transactional metrics and circuit state.
     *
     * @param context operational metrics and top selling titles
     * @return list of structured recommendation maps
     */
    List<Map<String, Object>> generateRecommendations(YieldIntelligenceContext context);

    /**
     * Generates executive morning briefing intelligence summarizing circuit performance.
     *
     * @param context operational metrics and top selling titles
     * @return markdown-formatted briefing narrative
     */
    String generateExecutiveBriefing(YieldIntelligenceContext context);
}
