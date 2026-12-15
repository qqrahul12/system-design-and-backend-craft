package com.skills.ai.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * PostgreSQL SSOT implementation of Transactional Outbox + RBAC-scoped Notifications.
 * Uses `FOR UPDATE SKIP LOCKED` to ensure horizontal multi-instance safety.
 */
@Slf4j
@Service
public class OutboxServiceImpl implements OutboxService {

    private static final int MAX_RETRIES = 3;

    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;
    private final Sinks.Many<NotificationMessage> notificationSink = Sinks.many().multicast().onBackpressureBuffer();

    public OutboxServiceImpl(
            JdbcTemplate jdbcTemplate,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper != null ? objectMapper : JsonUtils.getMapper();
    }

    private final RowMapper<OutboxEvent> outboxRowMapper = new RowMapper<>() {
        @Override
        public OutboxEvent mapRow(ResultSet rs, int rowNum) throws SQLException {
            return new OutboxEvent(
                    rs.getString("event_id"),
                    rs.getString("aggregate_type"),
                    rs.getString("aggregate_id"),
                    rs.getString("event_type"),
                    rs.getString("user_id"),
                    rs.getString("payload_json"),
                    rs.getString("idempotency_key"),
                    rs.getString("status"),
                    rs.getInt("retry_count"),
                    rs.getString("last_error"),
                    toInstant(rs.getTimestamp("next_attempt_at")),
                    toInstant(rs.getTimestamp("created_at")),
                    toInstant(rs.getTimestamp("processed_at"))
            );
        }
    };

    private final RowMapper<NotificationMessage> notificationRowMapper = new RowMapper<>() {
        @Override
        public NotificationMessage mapRow(ResultSet rs, int rowNum) throws SQLException {
            return new NotificationMessage(
                    rs.getString("notification_id"),
                    rs.getString("user_id"),
                    rs.getString("channel"),
                    rs.getString("title"),
                    rs.getString("message"),
                    rs.getString("event_type"),
                    rs.getString("reference_id"),
                    rs.getBoolean("is_read"),
                    toInstant(rs.getTimestamp("created_at"))
            );
        }
    };

    private Instant toInstant(Timestamp ts) {
        return ts != null ? ts.toInstant() : null;
    }

    @Override
    @Transactional
    public OutboxEvent enqueueEvent(
            String aggregateType,
            String aggregateId,
            String eventType,
            String userId,
            Map<String, Object> payload,
            String idempotencyKey
    ) {
        String eventId = "OUT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String safeUserId = (userId != null && !userId.isBlank()) ? userId : "usr-guest-anon";
        String safeIdemp = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? idempotencyKey
                : eventType + ":" + aggregateId;
        String payloadJson;
        try {
            payloadJson = objectMapper.writeValueAsString(payload != null ? payload : Map.of());
        } catch (Exception e) {
            payloadJson = "{}";
        }

        String insertSql = "INSERT INTO outbox_events (event_id, aggregate_type, aggregate_id, event_type, user_id, payload_json, idempotency_key, status) " +
                           "VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING') ON CONFLICT (idempotency_key) DO NOTHING";
        jdbcTemplate.update(insertSql, eventId, aggregateType, aggregateId, eventType, safeUserId, payloadJson, safeIdemp);

        List<OutboxEvent> rows = jdbcTemplate.query(
                "SELECT event_id, aggregate_type, aggregate_id, event_type, user_id, payload_json, idempotency_key, status, retry_count, last_error, next_attempt_at, created_at, processed_at " +
                "FROM outbox_events WHERE idempotency_key = ?",
                outboxRowMapper,
                safeIdemp
        );
        return rows.isEmpty() ? null : rows.get(0);
    }

    @Override
    @Transactional
    public List<OutboxEvent> claimPendingBatch(int limit) {
        String claimSql = "SELECT event_id, aggregate_type, aggregate_id, event_type, user_id, payload_json, idempotency_key, status, retry_count, last_error, next_attempt_at, created_at, processed_at " +
                          "FROM outbox_events WHERE status = ? AND next_attempt_at <= CURRENT_TIMESTAMP " +
                          "ORDER BY created_at ASC LIMIT ? FOR UPDATE SKIP LOCKED";
        List<OutboxEvent> claimed = jdbcTemplate.query(claimSql, outboxRowMapper, "PENDING", limit);
        for (OutboxEvent evt : claimed) {
            jdbcTemplate.update("UPDATE outbox_events SET status = 'PROCESSING' WHERE event_id = ?", evt.eventId());
        }
        return claimed;
    }

    @Override
    @Transactional
    public void markDispatched(String eventId) {
        jdbcTemplate.update(
                "UPDATE outbox_events SET status = 'DISPATCHED', processed_at = CURRENT_TIMESTAMP, last_error = NULL WHERE event_id = ?",
                eventId
        );
    }

    @Override
    @Transactional
    public void markRetryOrDlq(String eventId, int currentRetries, String error) {
        int nextRetries = currentRetries + 1;
        if (nextRetries >= MAX_RETRIES) {
            jdbcTemplate.update(
                    "UPDATE outbox_events SET status = 'FAILED_DLQ', retry_count = ?, last_error = ?, processed_at = CURRENT_TIMESTAMP WHERE event_id = ?",
                    nextRetries, error, eventId
            );
            return;
        }
        long backoffSeconds = (long) Math.pow(2, nextRetries) * 5L;
        Instant nextAttempt = Instant.now().plusSeconds(backoffSeconds);
        jdbcTemplate.update(
                "UPDATE outbox_events SET status = 'PENDING', retry_count = ?, last_error = ?, next_attempt_at = ? WHERE event_id = ?",
                nextRetries, error, Timestamp.from(nextAttempt), eventId
        );
    }

    @Override
    @Transactional
    public void saveNotification(NotificationMessage notification) {
        String sql = "INSERT INTO notifications (notification_id, user_id, channel, title, message, event_type, reference_id, is_read, created_at) " +
                     "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        Instant ts = notification.createdAt() != null ? notification.createdAt() : Instant.now();
        jdbcTemplate.update(
                sql,
                notification.notificationId(),
                notification.userId(),
                notification.channel(),
                notification.title(),
                notification.message(),
                notification.eventType(),
                notification.referenceId(),
                notification.read(),
                Timestamp.from(ts)
        );
        notificationSink.tryEmitNext(notification);
    }

    @Override
    public List<NotificationMessage> listUserNotifications(String userId) {
        String sql = "SELECT notification_id, user_id, channel, title, message, event_type, reference_id, is_read, created_at " +
                     "FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30";
        return jdbcTemplate.query(sql, notificationRowMapper, userId);
    }

    @Override
    @Transactional
    public boolean markNotificationRead(String notificationId, String userId) {
        int updated = jdbcTemplate.update(
                "UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?",
                notificationId, userId
        );
        return updated > 0;
    }

    @Override
    public Flux<NotificationMessage> getNotificationStream() {
        return notificationSink.asFlux();
    }

    @Override
    public List<OutboxEvent> listOutboxEvents(int limit) {
        String sql = "SELECT event_id, aggregate_type, aggregate_id, event_type, user_id, payload_json, idempotency_key, status, retry_count, last_error, next_attempt_at, created_at, processed_at " +
                     "FROM outbox_events ORDER BY created_at DESC LIMIT ?";
        return jdbcTemplate.query(sql, outboxRowMapper, limit);
    }

    @Override
    @Transactional
    public boolean retryDeadLetterEvent(String eventId) {
        int updated = jdbcTemplate.update(
                "UPDATE outbox_events SET status = 'PENDING', retry_count = 0, last_error = NULL, next_attempt_at = CURRENT_TIMESTAMP WHERE event_id = ?",
                eventId
        );
        return updated > 0;
    }
}
