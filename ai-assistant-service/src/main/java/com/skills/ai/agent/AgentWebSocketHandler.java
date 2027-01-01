package com.skills.ai.agent;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/** Live agent runs. The user comes from the session cookie of the handshake, never from a message. */
@Slf4j
@Component
@RequiredArgsConstructor
public class AgentWebSocketHandler extends TextWebSocketHandler {

    private final MultiAgentOrchestratorService orchestrator;
    private final AuthService auth;
    /** The stop flag of the run in progress, by connection. At most one run each. */
    private final Map<String, AtomicBoolean> running = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        send(session, Map.of("type", "CONNECTED", "sessionId", session.getId()));
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        Map<String, Object> request = JsonUtils.fromJson(message.getPayload(), new TypeReference<>() {});
        String action = request == null ? "" : String.valueOf(request.getOrDefault("action", "PING")).toUpperCase();
        switch (action) {
            case "PING" -> send(session, Map.of("type", "PONG", "timestamp", System.currentTimeMillis()));
            case "START" -> start(session, String.valueOf(request.getOrDefault("objective", "")), String.valueOf(request.getOrDefault("model", "groq")));
            case "INTERRUPT" -> {
                AtomicBoolean stop = running.get(session.getId());
                if (stop != null) stop.set(true);
                send(session, Map.of("type", "INTERRUPTED", "guidance", stop == null ? "Nothing is running."
                        : "Stopping. Nothing more will be bought; check your tickets for anything already completed."));
            }
            default -> send(session, Map.of("type", "ERROR", "message", "Unknown message."));
        }
    }

    private void start(WebSocketSession session, String objective, String model) {
        // Read again on every run: the role may have changed or the account been removed since the handshake.
        UserProfile caller = session.getPrincipal() == null ? null : auth.findById(session.getPrincipal().getName());
        if (caller == null || !caller.permissions().contains("AGENT_ORCHESTRATE")) {
            send(session, Map.of("type", "ERROR", "message", "You do not have permission to run agents."));
            return;
        }
        AtomicBoolean stop = new AtomicBoolean();
        if (running.putIfAbsent(session.getId(), stop) != null) {
            send(session, Map.of("type", "ERROR", "message", "A run is already in progress."));
            return;
        }
        send(session, Map.of("type", "SWARM_START", "objective", objective, "model", model));
        Thread.startVirtualThread(() -> {
            try {
                OrchestrationResponse r = orchestrator.orchestrate(new OrchestrationRequest(objective, model, null), caller, true,
                        step -> send(session, Map.of("type", "AGENT_STEP", "step", step)), stop::get);
                Map<String, Object> result = new HashMap<>();
                result.put("type", "FINAL_SYNTHESIS");
                result.put("synthesis", r.finalSynthesis());
                result.put("totalDurationMs", r.totalDurationMs());
                result.put("ticketId", r.ticketId());
                result.put("movieTitle", r.movieTitle());
                result.put("showTime", r.showTime());
                result.put("auditorium", r.auditorium());
                result.put("seats", r.seats());
                result.put("totalPaid", r.totalPaid());
                result.put("orderId", r.orderId());
                send(session, result);
            } catch (ApiException e) {
                send(session, Map.of("type", "ERROR", "message", e.getReason()));
            } catch (Exception e) {
                log.error("Agent run failed", e);
                send(session, Map.of("type", "ERROR", "message", "The run failed. Check your tickets before trying again."));
            } finally {
                running.remove(session.getId());
            }
        });
    }

    /** A closed page cannot be asked anything any more, so its run must not go on to pay. */
    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        AtomicBoolean stop = running.get(session.getId());
        if (stop != null) stop.set(true);
    }

    private void send(WebSocketSession session, Object payload) {
        synchronized (session) {
            if (!session.isOpen()) return;
            try {
                session.sendMessage(new TextMessage(JsonUtils.toJson(payload)));
            } catch (IOException e) {
                log.debug("Connection {} is gone: {}", session.getId(), e.getMessage());
            }
        }
    }
}
