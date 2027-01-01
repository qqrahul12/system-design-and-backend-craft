package com.promoservice.engine.concurrency.impl;

import com.promoservice.engine.concurrency.ReservationManager.ReservationResult;

import java.time.Duration;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.UUID;
import java.util.function.LongSupplier;

/**
 * Counts redemptions per promotion and per actor, and expires uncommitted holds.
 * Not thread-safe: the two managers differ only in how they serialise access to it.
 * State lives in this JVM; it is lost on restart and not shared between instances.
 */
class ReservationLedger {

    private final LongSupplier nanoClock;
    private final Map<String, Integer> perPromo = new HashMap<>();
    private final Map<ActorKey, Integer> perActor = new HashMap<>();
    private final Map<String, Hold> holds = new HashMap<>();
    private final PriorityQueue<Hold> byExpiry = new PriorityQueue<>(
            Comparator.comparing(Hold::expiresAtNanos, (a, b) -> Long.signum(a - b)));

    ReservationLedger(LongSupplier nanoClock) {
        this.nanoClock = nanoClock;
    }

    ReservationResult reserve(String promoId, String actorId, int maxGlobalLimit, int maxPerActorLimit, long ttlSeconds) {
        expireHolds();
        ActorKey actor = new ActorKey(promoId, actorId);
        if (perPromo.getOrDefault(promoId, 0) >= maxGlobalLimit) {
            return new ReservationResult(false, null, "GLOBAL_LIMIT_EXHAUSTED");
        }
        if (perActor.getOrDefault(actor, 0) >= maxPerActorLimit) {
            return new ReservationResult(false, null, "USER_LIMIT_EXCEEDED");
        }
        perPromo.merge(promoId, 1, Integer::sum);
        perActor.merge(actor, 1, Integer::sum);

        // Knowing the id is all it takes to commit or release a hold, so it must not be guessable.
        Hold hold = new Hold("res_" + UUID.randomUUID(), actor,
                nanoClock.getAsLong() + Duration.ofSeconds(ttlSeconds).toNanos());
        holds.put(hold.id(), hold);
        byExpiry.add(hold);
        return new ReservationResult(true, hold.id(), null);
    }

    /** Makes the redemption permanent: it keeps counting towards the limits and no longer expires. */
    boolean commit(String reservationId) {
        expireHolds();
        Hold hold = holds.remove(reservationId);
        return hold != null && byExpiry.remove(hold);
    }

    boolean release(String reservationId) {
        expireHolds();
        Hold hold = holds.remove(reservationId);
        if (hold == null) {
            return false;
        }
        byExpiry.remove(hold);
        uncount(hold);
        return true;
    }

    int getCurrentCount(String promoId) {
        expireHolds();
        return perPromo.getOrDefault(promoId, 0);
    }

    private void expireHolds() {
        long now = nanoClock.getAsLong();
        while (!byExpiry.isEmpty() && byExpiry.peek().expiresAtNanos() - now <= 0) {
            Hold expired = byExpiry.poll();
            holds.remove(expired.id());
            uncount(expired);
        }
    }

    private void uncount(Hold hold) {
        perPromo.computeIfPresent(hold.actor().promoId(), (k, n) -> n > 1 ? n - 1 : null);
        perActor.computeIfPresent(hold.actor(), (k, n) -> n > 1 ? n - 1 : null);
    }

    private record ActorKey(String promoId, String actorId) {}

    private record Hold(String id, ActorKey actor, long expiresAtNanos) {}
}
