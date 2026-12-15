package com.skills.ai.outbox;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Transactional Outbox Relay Worker (multi-tenant-notification-service pattern):
 * - Claims batches safely via PostgreSQL `FOR UPDATE SKIP LOCKED`.
 * - Dispatches across a Java 21 Virtual Threads executor.
 * - Uses Redis SET NX fast-path idempotency guard to prevent duplicate delivery.
 */
@Slf4j
@Component
public class OutboxRelayWorker {

    private static final String REDIS_IDEMP_PREFIX = "cinemind:outbox:dispatched:";

    private final OutboxService outboxService;
    private final List<NotificationChannelAdapter> channelAdapters;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final ExecutorService virtualExecutor = Executors.newVirtualThreadPerTaskExecutor();

    public OutboxRelayWorker(
            OutboxService outboxService,
            List<NotificationChannelAdapter> channelAdapters,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.outboxService = outboxService;
        this.channelAdapters = channelAdapters;
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper != null ? objectMapper : JsonUtils.getMapper();
    }

    @Scheduled(fixedDelay = 2000)
    public void pollAndDispatch() {
        List<OutboxEvent> batch;
        try {
            batch = outboxService.claimPendingBatch(20);
        } catch (Exception e) {
            log.debug("[OutboxRelayWorker] Poll skipped: {}", e.getMessage());
            return;
        }

        for (OutboxEvent event : batch) {
            virtualExecutor.submit(() -> processEvent(event));
        }
    }

    private void processEvent(OutboxEvent event) {
        try {
            if (redisTemplate != null) {
                try {
                    Boolean firstClaim = redisTemplate.opsForValue().setIfAbsent(
                            REDIS_IDEMP_PREFIX + event.idempotencyKey(),
                            "1",
                            Duration.ofHours(24)
                    );
                    if (Boolean.FALSE.equals(firstClaim)) {
                        outboxService.markDispatched(event.eventId());
                        return;
                    }
                } catch (Exception ignored) { /* fallback to DB state */ }
            }

            Map<String, Object> payload = objectMapper.readValue(
                    event.payloadJson(),
                    new TypeReference<Map<String, Object>>() {}
            );
            for (NotificationChannelAdapter adapter : channelAdapters) {
                adapter.dispatch(event, payload);
            }
            outboxService.markDispatched(event.eventId());
            log.info("[OutboxRelayWorker] Dispatched event={} type={} user={}", event.eventId(), event.eventType(), event.userId());
        } catch (Exception ex) {
            log.warn("[OutboxRelayWorker] Delivery failed for event={}: {}", event.eventId(), ex.getMessage());
            outboxService.markRetryOrDlq(event.eventId(), event.retryCount(), ex.getMessage());
        }
    }

    @PreDestroy
    public void shutdown() {
        virtualExecutor.close();
    }
}
