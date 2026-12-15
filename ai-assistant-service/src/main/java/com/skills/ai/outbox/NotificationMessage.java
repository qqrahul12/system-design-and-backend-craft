package com.skills.ai.outbox;

import java.time.Instant;

/**
 * User-scoped notification persisted in PostgreSQL and streamed via WebFlux SSE.
 */
public record NotificationMessage(
        String notificationId,
        String userId,
        String channel,
        String title,
        String message,
        String eventType,
        String referenceId,
        boolean read,
        Instant createdAt
) {}
