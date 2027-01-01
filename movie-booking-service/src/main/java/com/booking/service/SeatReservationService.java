package com.booking.service;

import com.booking.entity.SeatStatus;
import com.booking.entity.ShowSeatEntity;
import com.booking.exception.SeatNotFoundException;
import com.booking.repository.ShowSeatRepository;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Owns every change of a seat's status:
 * AVAILABLE -> RESERVED (hold) -> PAYMENT_PENDING (checkout started) -> BOOKED,
 * and back to AVAILABLE when a hold expires or a payment is declined.
 */
@Service
public class SeatReservationService {

    private final ShowSeatRepository showSeatRepository;
    private final RedissonClient redissonClient;
    private final Duration holdDuration;

    private static final String SEAT_NOT_AVAILABLE = "Seat Not Available: ";
    private static final String CONCURRENT_SEAT_BOOKED = "Please book another seat. This seat is not available: ";
    private static final String NOT_HELD = "You do not hold this seat, or your hold has expired: ";

    public SeatReservationService(ShowSeatRepository showSeatRepository,
                                  @Autowired(required = false) RedissonClient redissonClient,
                                  @Value("${booking.seat-hold.duration}") Duration holdDuration) {
        this.showSeatRepository = showSeatRepository;
        this.redissonClient = redissonClient;
        this.holdDuration = holdDuration;
    }

    /**
     * 1. Optimistic locking: the version column lets only one of several concurrent writers win.
     */
    @Transactional
    public ShowSeatEntity reserveShowSeatOptimistic(String showId, String seatNumber, String userId) {
        try {
            return hold(showSeatRepository.findByShowIdAndSeatNumber(showId, seatNumber).orElse(null), showId, seatNumber, userId);
        } catch (OptimisticLockingFailureException e) {
            throw new SeatNotFoundException(showId + ":" + seatNumber, CONCURRENT_SEAT_BOOKED);
        }
    }

    /**
     * 2. Pessimistic locking: SELECT ... FOR UPDATE makes concurrent writers queue for the row.
     */
    @Transactional
    public ShowSeatEntity reserveShowSeatPessimistic(String showId, String seatNumber, String userId) {
        try {
            return hold(showSeatRepository.findByShowIdAndSeatNumberPessimistic(showId, seatNumber).orElse(null), showId, seatNumber, userId);
        } catch (PessimisticLockingFailureException e) {
            throw new SeatNotFoundException(showId + ":" + seatNumber, CONCURRENT_SEAT_BOOKED);
        }
    }

    /**
     * 3. Redisson distributed lock, scoped to one seat of one show. Should the lock lapse, the version column still protects the row.
     */
    public ShowSeatEntity reserveShowSeatRedisson(String showId, String seatNumber, String userId) {
        if (redissonClient == null) {
            throw new IllegalStateException("Set booking.redisson.address to use Redisson locking");
        }
        RLock lock = redissonClient.getLock(getRedisLockKey(showId, seatNumber));
        boolean isAcquired = false;
        try {
            isAcquired = lock.tryLock(5, 10, TimeUnit.SECONDS);
            if (!isAcquired) {
                throw new SeatNotFoundException(showId + ":" + seatNumber, CONCURRENT_SEAT_BOOKED);
            }
            return hold(showSeatRepository.findByShowIdAndSeatNumber(showId, seatNumber).orElse(null), showId, seatNumber, userId);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new SeatNotFoundException(showId + ":" + seatNumber,  CONCURRENT_SEAT_BOOKED);
        } catch (OptimisticLockingFailureException e) {
            throw new SeatNotFoundException(showId + ":" + seatNumber, CONCURRENT_SEAT_BOOKED);
        } finally {
            if (isAcquired && lock.isHeldByCurrentThread()) {
                lock.unlock();
            }
        }
    }

    public String getRedisLockKey(String showId, String seatNumber) {
        return "lock:show:" + showId + ":seat:" + seatNumber;
    }

    /**
     * Turns the caller's own, unexpired hold into a pending payment. From here on the seat cannot expire
     * or be taken by someone else while the charge is in flight.
     */
    @Transactional
    public ShowSeatEntity startPayment(String showId, String seatNumber, String userId, String bookingId, String email) {
        ShowSeatEntity seat = lock(showId, seatNumber);
        Instant now = Instant.now();
        if (seat.getStatus() != SeatStatus.RESERVED || !seat.getReservedBy().equals(userId) || seat.isReservableAt(now)) {
            throw new SeatNotFoundException(showId + ":" + seatNumber, NOT_HELD);
        }
        seat.setStatus(SeatStatus.PAYMENT_PENDING);
        seat.setBookingId(bookingId);
        seat.setPaymentStartedAt(now);
        seat.setContactEmail(email);
        return seat;
    }

    /**
     * Books the seat for the checkout that paid for it.
     *
     * @return false if that checkout had already been confirmed
     */
    @Transactional
    public boolean confirmBooking(String showId, String seatNumber, String bookingId) {
        ShowSeatEntity seat = lock(showId, seatNumber);
        if (!bookingId.equals(seat.getBookingId())) {
            throw new IllegalStateException("Seat " + seat.getId() + " does not belong to booking " + bookingId);
        }
        if (seat.getStatus() == SeatStatus.BOOKED) {
            return false;
        }
        seat.setStatus(SeatStatus.BOOKED);
        seat.setHoldExpiresAt(null);
        return true;
    }

    /** Frees the seat after a declined payment, but only if it still belongs to that checkout. */
    @Transactional
    public void releaseDeclined(String showId, String seatNumber, String bookingId) {
        ShowSeatEntity seat = lock(showId, seatNumber);
        if (seat.getStatus() == SeatStatus.PAYMENT_PENDING && bookingId.equals(seat.getBookingId())) {
            seat.release();
        }
    }

    /** Gives up the caller's own hold. Someone else's hold is left alone. */
    @Transactional
    public void releaseHold(String showId, String seatNumber, String userId) {
        ShowSeatEntity seat = lock(showId, seatNumber);
        if (seat.getStatus() == SeatStatus.RESERVED && seat.getReservedBy().equals(userId)) {
            seat.release();
        }
    }

    @Transactional
    public int releaseExpiredHolds() {
        return showSeatRepository.releaseExpiredHolds(Instant.now());
    }

    public List<ShowSeatEntity> findPaymentsPendingLongerThan(Duration age) {
        return showSeatRepository.findByStatusAndPaymentStartedAtBefore(SeatStatus.PAYMENT_PENDING, Instant.now().minus(age));
    }

    private ShowSeatEntity hold(ShowSeatEntity seat, String showId, String seatNumber, String userId) {
        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("userId is required");
        }
        if (seat == null) {
            throw new SeatNotFoundException(showId + ":" + seatNumber);
        }
        Instant now = Instant.now();
        if (!seat.isReservableAt(now)) {
            throw new SeatNotFoundException(showId + ":" + seatNumber, SEAT_NOT_AVAILABLE);
        }
        seat.hold(userId, now.plus(holdDuration));
        return showSeatRepository.saveAndFlush(seat);
    }

    private ShowSeatEntity lock(String showId, String seatNumber) {
        return showSeatRepository.findByShowIdAndSeatNumberPessimistic(showId, seatNumber)
                .orElseThrow(() -> new SeatNotFoundException(showId + ":" + seatNumber));
    }
}
