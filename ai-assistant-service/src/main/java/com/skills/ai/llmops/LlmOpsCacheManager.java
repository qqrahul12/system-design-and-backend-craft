package com.skills.ai.llmops;

import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Collections;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

/** Bounded cache of real model answers. Outage messages must never be stored here. */
@Component
public class LlmOpsCacheManager {

    public record CachedEntry(String response, String model, Instant expiresAt, long originalLatencyMs) {}

    private static final int MAX_ENTRIES = 1000;
    private static final long TTL_SECONDS = 3600;

    private final Map<String, CachedEntry> cache = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, CachedEntry> eldest) {
            return size() > MAX_ENTRIES;
        }
    });
    private final AtomicLong requests = new AtomicLong();
    private final AtomicLong hits = new AtomicLong();
    private final AtomicLong savedLatencyMs = new AtomicLong();

    /** Includes the system prompt, so a changed schedule or menu gets a fresh answer. */
    public String key(String provider, String systemPrompt, String message) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(
                    String.join("\0", provider, systemPrompt, message.trim()).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public Optional<CachedEntry> get(String key) {
        requests.incrementAndGet();
        CachedEntry entry = cache.get(key);
        if (entry == null || Instant.now().isAfter(entry.expiresAt())) return Optional.empty();
        hits.incrementAndGet();
        savedLatencyMs.addAndGet(entry.originalLatencyMs());
        return Optional.of(entry);
    }

    public void put(String key, String response, String model, long latencyMs) {
        cache.put(key, new CachedEntry(response, model, Instant.now().plusSeconds(TTL_SECONDS), latencyMs));
    }

    public Map<String, Object> getMetrics() {
        long total = requests.get();
        long hit = hits.get();
        return Map.of(
                "totalRequests", total,
                "cacheHits", hit,
                "cacheMisses", total - hit,
                "hitRatePercentage", total == 0 ? 0.0 : Math.round(hit * 1000.0 / total) / 10.0,
                "totalSavedLatencyMs", savedLatencyMs.get(),
                "activeCachedEntries", cache.size(),
                "estimatedCostSavedUsd", Math.round(hit * 3.0) / 10000.0); // assumes $0.0003 a call
    }

    public void clear() {
        cache.clear();
        requests.set(0);
        hits.set(0);
        savedLatencyMs.set(0);
    }
}
