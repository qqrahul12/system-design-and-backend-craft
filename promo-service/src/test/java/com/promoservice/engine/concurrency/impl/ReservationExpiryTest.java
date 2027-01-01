package com.promoservice.engine.concurrency.impl;

import com.promoservice.engine.concurrency.ReservationManager;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;
import java.util.function.LongSupplier;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class ReservationExpiryTest {

    private final AtomicLong nanos = new AtomicLong();

    static Stream<Function<LongSupplier, ReservationManager>> managers() {
        return Stream.of(InMemoryLockingReservationManager::new, SynchronizedReservationManager::new);
    }

    @ParameterizedTest
    @MethodSource("managers")
    void uncommittedHoldExpiresAfterItsTtl(Function<LongSupplier, ReservationManager> factory) {
        ReservationManager manager = factory.apply(nanos::get);
        String held = manager.reserve("P", "alice", 1, 1, 60).reservationId();

        advance(59);
        assertEquals("GLOBAL_LIMIT_EXHAUSTED", manager.reserve("P", "bob", 1, 1, 60).failureReason());

        advance(1);
        assertEquals(0, manager.getCurrentCount("P"));
        assertFalse(manager.commit(held));
        assertFalse(manager.release(held));
        assertTrue(manager.reserve("P", "alice", 1, 1, 60).success(), "the per-actor count is freed as well");
    }

    @ParameterizedTest
    @MethodSource("managers")
    void committedRedemptionNeverExpires(Function<LongSupplier, ReservationManager> factory) {
        ReservationManager manager = factory.apply(nanos::get);
        assertTrue(manager.commit(manager.reserve("P", "alice", 1, 1, 60).reservationId()));

        advance(3600);

        assertEquals(1, manager.getCurrentCount("P"));
        assertFalse(manager.reserve("P", "bob", 1, 1, 60).success());
    }

    private void advance(long seconds) {
        nanos.addAndGet(TimeUnit.SECONDS.toNanos(seconds));
    }
}
