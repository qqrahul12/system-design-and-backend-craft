package com.skills.ai.outbox;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.util.JsonUtils;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Delivers committed outbox events at least once. A crash between delivery and bookkeeping means the
 * event is sent again, so every channel must ignore an event id it has already handled.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OutboxRelayWorker {

    private final OutboxService outbox;
    private final List<NotificationChannelAdapter> channels;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();

    @Scheduled(fixedDelay = 2000)
    public void pollAndDispatch() {
        try {
            for (OutboxEvent event : outbox.claimPendingBatch(20)) executor.submit(() -> deliver(event));
        } catch (Exception e) {
            log.warn("Outbox poll failed, will try again: {}", e.getMessage());
        }
    }

    private void deliver(OutboxEvent event) {
        try {
            Map<String, Object> payload = JsonUtils.getMapper().readValue(event.payloadJson(), new TypeReference<>() {});
            for (NotificationChannelAdapter channel : channels) channel.dispatch(event, payload);
            outbox.markDispatched(event.eventId());
        } catch (Exception e) {
            log.warn("Delivery of {} failed: {}", event.eventId(), e.getMessage());
            outbox.markRetryOrDlq(event.eventId(), event.retryCount(), e.getMessage());
        }
    }

    @PreDestroy
    public void shutdown() {
        executor.close();
    }
}
