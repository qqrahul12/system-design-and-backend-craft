package com.booking.service;

import com.booking.MovieBookingApplication;
import com.booking.entity.SeatStatus;
import com.booking.entity.ShowSeatEntity;
import com.booking.exception.SeatNotFoundException;
import com.booking.repository.ShowSeatRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(classes = MovieBookingApplication.class)
public class SeatConcurrencyStressTest {

    @Autowired
    private SeatReservationService seatReservationService;

    @Autowired
    private ShowSeatRepository showSeatRepository;

    @BeforeEach
    void setUp() {
        showSeatRepository.deleteAll();
        ShowSeatEntity seat = ShowSeatEntity.builder()
                .id("SHOW_6PM:A1")
                .showId("SHOW_6PM")
                .seatNumber("A1")
                .seatCategory("VIP")
                .status(SeatStatus.AVAILABLE)
                .price(new BigDecimal("15.00"))
                .build();
        showSeatRepository.save(seat);
    }

    @Test
    @DisplayName("Stress Test: 100 concurrent threads reserving Seat A1 for SHOW_6PM with Optimistic Locking")
    void testOptimisticLockingConcurrency() throws InterruptedException {
        int threads = 100;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger rejectedCount = new AtomicInteger(0);

        for (int i = 0; i < threads; i++) {
            String user = "user-" + i;
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    seatReservationService.reserveShowSeatOptimistic("SHOW_6PM", "A1", user);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    rejectedCount.incrementAndGet();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        readyLatch.await();
        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        System.out.println("Optimistic Lock Result -> Success: " + successCount.get() + ", Rejected: " + rejectedCount.get());

        assertEquals(1, successCount.get(), "Only 1 thread should successfully reserve Seat A1 for SHOW_6PM!");
        assertEquals(99, rejectedCount.get(), "99 threads should be rejected!");
    }

    @Test
    @DisplayName("Stress Test: 100 concurrent threads reserving Seat A1 for SHOW_6PM with Pessimistic Locking")
    void testPessimisticLockingConcurrency() throws InterruptedException {
        int threads = 100;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger successCount = new AtomicInteger(0);
        AtomicInteger rejectedCount = new AtomicInteger(0);

        for (int i = 0; i < threads; i++) {
            String user = "user-" + i;
            executor.submit(() -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    seatReservationService.reserveShowSeatPessimistic("SHOW_6PM", "A1", user);
                    successCount.incrementAndGet();
                } catch (Exception e) {
                    rejectedCount.incrementAndGet();
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        readyLatch.await();
        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        System.out.println("Pessimistic Lock Result -> Success: " + successCount.get() + ", Rejected: " + rejectedCount.get());

        assertEquals(1, successCount.get(), "Only 1 thread should successfully reserve Seat A1 for SHOW_6PM!");
        assertEquals(99, rejectedCount.get(), "99 threads should be rejected!");
    }

    @Test
    @DisplayName("A hold records its owner, blocks others until it expires, and can then be taken over")
    void expiredHoldCanBeTakenOver() {
        ShowSeatEntity held = seatReservationService.reserveShowSeatOptimistic("SHOW_6PM", "A1", "alice");
        assertEquals("alice", held.getReservedBy());
        long seconds = Duration.between(Instant.now(), held.getHoldExpiresAt()).toSeconds();
        assertTrue(seconds > 590 && seconds <= 600, "default hold is 10 minutes, was " + seconds + "s");
        assertThrows(SeatNotFoundException.class, () -> seatReservationService.reserveShowSeatOptimistic("SHOW_6PM", "A1", "bob"));
        assertThrows(SeatNotFoundException.class, () -> seatReservationService.reserveShowSeatPessimistic("SHOW_6PM", "A1", "bob"));

        expireHold();

        assertEquals("bob", seatReservationService.reserveShowSeatOptimistic("SHOW_6PM", "A1", "bob").getReservedBy());
    }

    @Test
    @DisplayName("The sweeper frees expired holds and leaves live ones alone")
    void sweeperReleasesOnlyExpiredHolds() {
        seatReservationService.reserveShowSeatOptimistic("SHOW_6PM", "A1", "alice");
        assertEquals(0, seatReservationService.releaseExpiredHolds());

        expireHold();

        assertEquals(1, seatReservationService.releaseExpiredHolds());
        ShowSeatEntity seat = showSeatRepository.findByShowIdAndSeatNumber("SHOW_6PM", "A1").orElseThrow();
        assertEquals(SeatStatus.AVAILABLE, seat.getStatus());
        assertNull(seat.getReservedBy());
    }

    private void expireHold() {
        ShowSeatEntity seat = showSeatRepository.findByShowIdAndSeatNumber("SHOW_6PM", "A1").orElseThrow();
        seat.setHoldExpiresAt(Instant.now().minusSeconds(1));
        showSeatRepository.save(seat);
    }
}
