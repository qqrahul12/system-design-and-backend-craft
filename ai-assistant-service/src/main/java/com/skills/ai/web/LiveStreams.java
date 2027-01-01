package com.skills.ai.web;

import lombok.RequiredArgsConstructor;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Opens the live event streams, and ends them at shutdown so that connected browsers do not delay it. */
@Component
@RequiredArgsConstructor
public class LiveStreams {

    private final StringRedisTemplate redis;
    private final RedisMessageListenerContainer listeners;
    private final List<EventBroadcaster<?>> open = new CopyOnWriteArrayList<>();

    public <T> EventBroadcaster<T> open(ChannelTopic topic, Class<T> type) {
        EventBroadcaster<T> broadcaster = new EventBroadcaster<>(redis, listeners, topic, type);
        open.add(broadcaster);
        return broadcaster;
    }

    /**
     * Formats events for the browser. The first heartbeat opens the response at once, so the page knows it is
     * connected; later ones keep proxies from closing a quiet stream and reveal browsers that are gone.
     */
    public static <T> Flux<ServerSentEvent<T>> sse(String name, Flux<T> events) {
        Flux<ServerSentEvent<T>> heartbeats = Flux.interval(Duration.ZERO, Duration.ofSeconds(15)).onBackpressureDrop()
                .map(i -> ServerSentEvent.<T>builder().comment("heartbeat").build())
                .takeUntilOther(events.ignoreElements());
        return Flux.merge(events.map(e -> ServerSentEvent.builder(e).event(name).build()), heartbeats);
    }

    @EventListener(ContextClosedEvent.class)
    public void endAll() {
        open.forEach(EventBroadcaster::end);
    }
}
