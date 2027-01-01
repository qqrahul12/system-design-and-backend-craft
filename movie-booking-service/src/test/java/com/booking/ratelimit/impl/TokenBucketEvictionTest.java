package com.booking.ratelimit.impl;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class TokenBucketEvictionTest {

    private final AtomicLong nanos = new AtomicLong();

    @Test
    void numberOfTrackedClientsIsBounded() {
        var limiter = new TokenBucketRateLimiter(10, 2, 100, nanos::get);
        for (int i = 0; i < 10_000; i++) {
            limiter.tryAcquire("client-" + i);
        }
        assertTrue(limiter.trackedClients() <= 100, "tracked " + limiter.trackedClients());
    }

    @Test
    void idleBucketsExpireOnceTheyWouldBeFull() {
        var limiter = new TokenBucketRateLimiter(10, 2, 100, nanos::get);
        limiter.tryAcquire("client");
        nanos.addAndGet(Duration.ofSeconds(5).toNanos());
        assertEquals(1, limiter.trackedClients());
        nanos.addAndGet(Duration.ofSeconds(2).toNanos());
        assertEquals(0, limiter.trackedClients());
    }
}
