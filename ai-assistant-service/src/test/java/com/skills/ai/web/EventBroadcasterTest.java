package com.skills.ai.web;

import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class EventBroadcasterTest {

    /** An open stream would otherwise hold up every restart until the graceful shutdown times out. */
    @Test
    void shutdownEndsOpenStreams() {
        LiveStreams streams = new LiveStreams(mock(StringRedisTemplate.class), mock(RedisMessageListenerContainer.class));
        EventBroadcaster<String> events = streams.open(new ChannelTopic("t"), String.class);
        var open = LiveStreams.sse("e", events.events()).filter(e -> e.data() != null).map(e -> e.data()).collectList().toFuture();
        events.publish("hello");
        streams.endAll();
        assertThat(open.orTimeout(Duration.ofSeconds(2).toMillis(), java.util.concurrent.TimeUnit.MILLISECONDS).join()).containsExactly("hello");
    }
}
