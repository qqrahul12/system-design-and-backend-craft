package com.booking.ratelimit.filter;

import com.booking.ratelimit.RateLimitResult;
import com.booking.ratelimit.RateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Set;

@Component
public class RateLimitingFilter extends OncePerRequestFilter {

    private final RateLimiter rateLimiter;
    private final Set<String> trustedProxies;

    public RateLimitingFilter(RateLimiter rateLimiter,
                              @Value("${booking.rate-limit.trusted-proxies}") Set<String> trustedProxies) {
        this.rateLimiter = rateLimiter;
        this.trustedProxies = trustedProxies;
    }

    final String jsonResponse = """
    {
        "error": "Too Many Requests",
        "message": "Rate limit exceeded. Please try again later."
    }
    """;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {
        String clientIp = extractClientIp(request);
        RateLimitResult result = rateLimiter.tryAcquire(clientIp);
        if (result != null && result.allowed()) {
            response.setHeader("X-rate-limit-remaining", String.valueOf(result.remainingTokens()));
            filterChain.doFilter(request, response);
        } else  {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("X-rate-limit-remaining", "0");
            response.setHeader("X-retry-after", "5");
            response.setContentType("application/json");
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write(jsonResponse);
        }
    }

    /**
     * The address to limit. X-Forwarded-For is only believed when the peer is a trusted proxy, and is
     * read from the right: each proxy appends the address it saw, whereas the left end is client input.
     */
    private String extractClientIp(HttpServletRequest request) {
        String client = request.getRemoteAddr();
        List<String> hops = new ArrayList<>();
        for (String header : Collections.list(request.getHeaders("X-Forwarded-For"))) {
            hops.addAll(Arrays.asList(header.split(",")));
        }
        for (int i = hops.size() - 1; i >= 0 && trustedProxies.contains(client); i--) {
            String hop = hops.get(i).trim();
            if (hop.isEmpty()) {
                break;
            }
            client = hop;
        }
        return client;
    }
}
