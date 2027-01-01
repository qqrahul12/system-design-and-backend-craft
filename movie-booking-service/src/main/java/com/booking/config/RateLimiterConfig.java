package com.booking.config;

import com.booking.ratelimit.RateLimiter;
import com.booking.ratelimit.impl.TokenBucketRateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class RateLimiterConfig {

    @Bean
    public RateLimiter rateLimiter(@Value("${booking.rate-limit.capacity}") double capacity,
                                   @Value("${booking.rate-limit.refill-per-second}") double refillPerSecond,
                                   @Value("${booking.rate-limit.max-clients}") long maxClients) {
        return new TokenBucketRateLimiter(capacity, refillPerSecond, maxClients);
    }
}
