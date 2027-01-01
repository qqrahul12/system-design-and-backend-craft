package com.promoservice.engine.concurrency.impl;

import com.promoservice.engine.concurrency.ReservationManager;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.function.LongSupplier;

/**
 * Approach 2: the object monitor (synchronized) around the same in-memory ledger. Single JVM only, no Redis involved.
 */
@Service("synchronizedReservationManager")
public class SynchronizedReservationManager implements ReservationManager {

    private final ReservationLedger ledger;

    @Autowired
    public SynchronizedReservationManager() {
        this(System::nanoTime);
    }

    SynchronizedReservationManager(LongSupplier nanoClock) {
        this.ledger = new ReservationLedger(nanoClock);
    }

    @Override
    public synchronized ReservationResult reserve(String promoId, String actorId, int maxGlobalLimit, int maxPerActorLimit, long ttlSeconds) {
        return ledger.reserve(promoId, actorId, maxGlobalLimit, maxPerActorLimit, ttlSeconds);
    }

    @Override
    public synchronized boolean commit(String reservationId) {
        return ledger.commit(reservationId);
    }

    @Override
    public synchronized boolean release(String reservationId) {
        return ledger.release(reservationId);
    }

    @Override
    public synchronized int getCurrentCount(String promoId) {
        return ledger.getCurrentCount(promoId);
    }
}
