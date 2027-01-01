package com.booking.ratelimit.impl;

import com.booking.ratelimit.RateLimitResult;
import com.booking.ratelimit.RateLimiter;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;

import java.time.Duration;

/** One bucket per client, held in memory of this instance. */
public class TokenBucketRateLimiter implements RateLimiter {

    private static final long DEFAULT_MAX_CLIENTS = 100_000;

    private final double capacity;
    private final double refillRatePerSecond;
    private final Cache<String, TokenBucket> buckets;

    public TokenBucketRateLimiter(double capacity, double refillRatePerSecond) {
        this(capacity, refillRatePerSecond, DEFAULT_MAX_CLIENTS);
    }

    public TokenBucketRateLimiter(double capacity, double refillRatePerSecond, long maxClients) {
        this(capacity, refillRatePerSecond, maxClients, Ticker.systemTicker());
    }

    TokenBucketRateLimiter(double capacity, double refillRatePerSecond, long maxClients, Ticker ticker) {
        this.capacity = capacity;
        this.refillRatePerSecond = refillRatePerSecond;
        // A bucket idle long enough to refill equals a new one, so dropping it changes no decision.
        long refillSeconds = (long) Math.ceil(capacity / refillRatePerSecond);
        this.buckets = Caffeine.newBuilder()
                .maximumSize(maxClients)
                .expireAfterAccess(Duration.ofSeconds(refillSeconds + 1))
                .ticker(ticker)
                .build();
    }

    @Override
    public RateLimitResult tryAcquire(String clientIp) {
        return buckets.get(clientIp, ip -> new TokenBucket(capacity, refillRatePerSecond)).tryConsume();
    }

    long trackedClients() {
        buckets.cleanUp();
        return buckets.estimatedSize();
    }
}
