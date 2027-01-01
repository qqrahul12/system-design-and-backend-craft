package com.booking.cache.impl.lru;

import org.junit.jupiter.api.Test;

import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

/** Expiry against a clock the test moves by hand. */
class LruCacheTtlTest {

    private long now = Long.MAX_VALUE - 10; // close to overflow, which nanoTime() is allowed to be
    private final LruCache<String, String> cache = new LruCache<>(3, 1000, () -> now);

    @Test
    void entryExpiresAfterItsTtl() {
        cache.put("K", "V");
        advance(999);
        assertEquals("V", cache.get("K"));
        assertEquals(1, cache.getTimeToLive("K"));

        advance(1);
        assertNull(cache.get("K"));
        assertEquals(0, cache.getTimeToLive("K"));
        assertTrue(cache.isEmpty());
    }

    @Test
    void readingDoesNotExtendTheTtlButWritingDoes() {
        cache.put("read", "V");
        cache.put("written", "V");
        advance(600);
        cache.get("read");
        cache.put("written", "V2");
        advance(600);

        assertEquals(1, cache.size());
        assertNull(cache.get("read"));
        assertEquals("V2", cache.get("written"));
    }

    @Test
    void rejectsNonPositiveLimits() {
        assertThrows(IllegalArgumentException.class, () -> new LruCache<>(0));
        assertThrows(IllegalArgumentException.class, () -> new LruCache<>(3, 0));
    }

    private void advance(long millis) {
        now += TimeUnit.MILLISECONDS.toNanos(millis);
    }
}
