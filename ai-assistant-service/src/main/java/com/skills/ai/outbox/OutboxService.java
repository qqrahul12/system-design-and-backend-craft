package com.skills.ai.outbox;

import reactor.core.publisher.Flux;

import java.util.List;
import java.util.Map;

/**
 * Service abstraction for Transactional Outbox queueing, SKIP LOCKED claim/dispatch,
 * and RBAC-scoped user notifications.
 */
public interface OutboxService {

    OutboxEvent enqueueEvent(
            String aggregateType,
            String aggregateId,
            String eventType,
            String userId,
            Map<String, Object> payload,
            String idempotencyKey
    );

    List<OutboxEvent> claimPendingBatch(int limit);

    void markDispatched(String eventId);

    void markRetryOrDlq(String eventId, int currentRetries, String error);

    void saveNotification(NotificationMessage notification);

    List<NotificationMessage> listUserNotifications(String userId);

    boolean markNotificationRead(String notificationId, String userId);

    Flux<NotificationMessage> getNotificationStream();

    List<OutboxEvent> listOutboxEvents(int limit);

    boolean retryDeadLetterEvent(String eventId);
}
