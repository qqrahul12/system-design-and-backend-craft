package com.promoservice.engine.concurrency.impl;

import com.promoservice.engine.concurrency.ReservationManager;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.concurrent.locks.ReentrantLock;
import java.util.function.LongSupplier;

/**
 * Approach 1: a fair ReentrantLock around the in-memory ledger. Single JVM only.
 */
@Service("inMemoryReservationManager")
public class InMemoryLockingReservationManager implements ReservationManager {

    // Fair, so that waiting callers are served in arrival order
    private final ReentrantLock lock = new ReentrantLock(true);
    private final ReservationLedger ledger;

    @Autowired
    public InMemoryLockingReservationManager() {
        this(System::nanoTime);
    }

    InMemoryLockingReservationManager(LongSupplier nanoClock) {
        this.ledger = new ReservationLedger(nanoClock);
    }

    @Override
    public ReservationResult reserve(String promoId, String actorId, int maxGlobalLimit, int maxPerActorLimit, long ttlSeconds) {
        lock.lock();
        try {
            return ledger.reserve(promoId, actorId, maxGlobalLimit, maxPerActorLimit, ttlSeconds);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public boolean commit(String reservationId) {
        lock.lock();
        try {
            return ledger.commit(reservationId);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public boolean release(String reservationId) {
        lock.lock();
        try {
            return ledger.release(reservationId);
        } finally {
            lock.unlock();
        }
    }

    @Override
    public int getCurrentCount(String promoId) {
        lock.lock();
        try {
            return ledger.getCurrentCount(promoId);
        } finally {
            lock.unlock();
        }
    }
}
