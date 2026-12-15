package com.skills.ai.outbox;

import java.time.Instant;

/**
 * Immutable Transactional Outbox event persisted atomically with domain mutations.
 */
public record OutboxEvent(
        String eventId,
        String aggregateType,
        String aggregateId,
        String eventType,
        String userId,
        String payloadJson,
        String idempotencyKey,
        String status,
        int retryCount,
        String lastError,
        Instant nextAttemptAt,
        Instant createdAt,
        Instant processedAt
) {}
