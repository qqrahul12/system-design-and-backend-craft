package com.skills.ai.outbox;

import com.skills.ai.auth.AuthService;
import com.skills.ai.web.LiveStreams;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.util.List;
import java.util.Map;

/**
 * Thin REST + WebFlux SSE Controller for RBAC-scoped Notifications & Outbox Relay Monitor.
 */
@RestController
@RequiredArgsConstructor
public class NotificationController {

    private final OutboxService outboxService;
    private final AuthService authService;

    @GetMapping("/api/v1/notifications")
    public List<NotificationMessage> listMyNotifications() {
        authService.requireAuthenticated();
        AuthService.UserProfile user = authService.getCurrentUser();
        return outboxService.listUserNotifications(user.userId());
    }

    @PostMapping("/api/v1/notifications/{id}/read")
    public ResponseEntity<Map<String, Object>> markRead(@PathVariable("id") String id) {
        authService.requireAuthenticated();
        AuthService.UserProfile user = authService.getCurrentUser();
        boolean updated = outboxService.markNotificationRead(id, user.userId());
        if (!updated) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(Map.of("notificationId", id, "read", true));
    }

    @GetMapping(value = "/api/v1/notifications/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<NotificationMessage>> streamNotifications() {
        // Signed-out visitors get a quiet stream: the page header opens it for everyone.
        AuthService.UserProfile user = authService.getCurrentUser();
        return LiveStreams.sse("notification", outboxService.getNotificationStream()
                .filter(n -> user.isAuthenticated() && user.userId().equals(n.userId())));
    }

    @GetMapping("/api/v1/outbox/events")
    public List<OutboxEvent> listOutboxEvents(@RequestParam(defaultValue = "40") int limit) {
        authService.requirePermission("APM_TRACES");
        return outboxService.listOutboxEvents(Math.min(100, Math.max(1, limit)));
    }

    @PostMapping("/api/v1/outbox/events/{id}/retry")
    public ResponseEntity<Map<String, Object>> retryOutboxEvent(@PathVariable("id") String id) {
        authService.requirePermission("APM_TRACES");
        boolean reset = outboxService.retryDeadLetterEvent(id);
        if (!reset) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(Map.of("eventId", id, "status", "PENDING"));
    }
}
