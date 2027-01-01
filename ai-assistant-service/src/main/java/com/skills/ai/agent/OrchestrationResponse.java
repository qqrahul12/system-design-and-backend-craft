package com.skills.ai.agent;

import java.math.BigDecimal;
import java.util.List;

/**
 * Result payload containing the full multi-agent orchestration trace, status, and synthesis.
 */
public record OrchestrationResponse(
        String objective,
        String executionMode,
        String modelUsed,
        String planSummary,
        String finalSynthesis,
        List<AgentExecutionStep> steps,
        List<AgentPersona> agents,
        List<AgentGraphNode> nodes,
        List<AgentGraphEdge> edges,
        long totalDurationMs,
        boolean success,
        String ticketId,
        String txnId,
        String movieTitle,
        String showTime,
        String auditorium,
        List<String> seats,
        BigDecimal totalPaid,
        String orderId
) {}
