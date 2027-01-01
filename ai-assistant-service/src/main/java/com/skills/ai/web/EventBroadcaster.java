package com.skills.ai.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.util.AfterCommit;
import com.skills.ai.util.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

/**
 * Live events for connected browsers, shared between server instances through Redis pub/sub.
 * The sink outlives its subscribers: the stream keeps working after the last browser leaves.
 */
@Slf4j
public class EventBroadcaster<T> {

    private final String nodeId = UUID.randomUUID().toString();
    private final Sinks.Many<T> sink = Sinks.many().multicast().directBestEffort();
    private final StringRedisTemplate redis;
    private final ChannelTopic topic;

    EventBroadcaster(StringRedisTemplate redis, RedisMessageListenerContainer listeners, ChannelTopic topic, Class<T> type) {
        this.redis = redis;
        this.topic = topic;
        listeners.addMessageListener((message, pattern) -> {
            try {
                JsonNode event = JsonUtils.getMapper().readTree(message.getBody());
                if (!nodeId.equals(event.path("nodeId").asText())) {
                    emit(JsonUtils.getMapper().treeToValue(event.get("data"), type));
                }
            } catch (Exception e) {
                log.warn("Ignored an unreadable event on {}: {}", topic.getTopic(), e.getMessage());
            }
        }, topic);
    }

    public Flux<T> events() {
        return sink.asFlux();
    }

    /** Sends once the current transaction commits, or immediately when there is none. */
    public void publish(T event) {
        AfterCommit.run(() -> {
            emit(event);
            CompletableFuture.runAsync(() ->
                    redis.convertAndSend(topic.getTopic(), JsonUtils.toJson(Map.of("nodeId", nodeId, "data", event))))
                    .exceptionally(e -> {
                        log.warn("Other instances missed an event on {}: {}", topic.getTopic(), e.getMessage());
                        return null;
                    });
        });
    }

    void end() {
        sink.tryEmitComplete();
    }

    private void emit(T event) {
        sink.emitNext(event, Sinks.EmitFailureHandler.busyLooping(Duration.ofMillis(100)));
    }
}
