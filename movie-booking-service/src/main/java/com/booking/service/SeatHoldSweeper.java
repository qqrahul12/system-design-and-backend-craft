package com.booking.service;

import com.booking.entity.ShowSeatEntity;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** Background clean-up of seats that a checkout left behind. */
@Slf4j
@Component
public class SeatHoldSweeper {

    private final SeatReservationService seatReservationService;
    private final AsyncBookingProcessor bookingProcessor;
    private final Duration retryPendingAfter;

    public SeatHoldSweeper(SeatReservationService seatReservationService, AsyncBookingProcessor bookingProcessor,
                           @Value("${booking.payment.retry-pending-after}") Duration retryPendingAfter) {
        this.seatReservationService = seatReservationService;
        this.bookingProcessor = bookingProcessor;
        this.retryPendingAfter = retryPendingAfter;
    }

    /** Expired holds can be taken over anyway; this makes them show up as available. */
    @Scheduled(fixedDelayString = "${booking.seat-hold.sweep-interval}", initialDelayString = "${booking.seat-hold.sweep-interval}")
    public void releaseExpiredHolds() {
        int released = seatReservationService.releaseExpiredHolds();
        if (released > 0) {
            log.info("Released {} expired seat holds", released);
        }
    }

    /** Finds out what became of charges whose outcome was unknown. */
    @Scheduled(fixedDelayString = "${booking.seat-hold.sweep-interval}", initialDelayString = "${booking.seat-hold.sweep-interval}")
    public void settlePendingPayments() {
        for (ShowSeatEntity seat : seatReservationService.findPaymentsPendingLongerThan(retryPendingAfter)) {
            bookingProcessor.settle(seat);
        }
    }
}
