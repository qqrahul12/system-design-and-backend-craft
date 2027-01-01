package com.booking.service;

import com.booking.dto.BookingStatus;
import com.booking.dto.BookingTask;
import com.booking.dto.PaymentResult;
import com.booking.entity.ShowSeatEntity;
import com.booking.exception.SeatNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;

/** Checkout of a held seat: start payment, charge, then book or release. */
@Slf4j
@Service
public class AsyncBookingProcessor {

    private final SeatReservationService seatReservationService;
    private final PaymentGatewayClient paymentGatewayClient;
    private final BookingNotifier bookingNotifier;
    private final ExecutorService bookingThreadPool;

    public AsyncBookingProcessor(SeatReservationService seatReservationService,
                                 PaymentGatewayClient paymentGatewayClient,
                                 BookingNotifier bookingNotifier,
                                 @Qualifier("bookingThreadPool") ExecutorService bookingThreadPool) {
        this.seatReservationService = seatReservationService;
        this.paymentGatewayClient = paymentGatewayClient;
        this.bookingNotifier = bookingNotifier;
        this.bookingThreadPool = bookingThreadPool;
    }

    public CompletableFuture<BookingTask> processBookingAsync(BookingTask task) {
        return CompletableFuture.supplyAsync(() -> checkout(task), bookingThreadPool);
    }

    private BookingTask checkout(BookingTask task) {
        String bookingId = "BK-" + UUID.randomUUID();
        ShowSeatEntity seat;
        try {
            seat = seatReservationService.startPayment(
                    task.getShowId(), task.getSeatNumber(), task.getUserId(), bookingId, task.getUserEmail());
        } catch (SeatNotFoundException e) {
            log.info("Checkout refused: {}", e.getMessage());
            task.setStatus(BookingStatus.FAILED);
            return task;
        }
        task.setBookingId(bookingId);
        task.setAmount(seat.getPrice()); // the price of the seat, never an amount sent by the client
        task.setStatus(settle(seat));
        return task;
    }

    /**
     * Charges a seat in PAYMENT_PENDING and applies the outcome. Repeating it is safe, because the booking id
     * is the idempotency key. Anything unexpected leaves the seat pending: the user may have paid.
     */
    public BookingStatus settle(ShowSeatEntity seat) {
        boolean newlyConfirmed;
        try {
            PaymentResult payment = paymentGatewayClient.charge(seat.getBookingId(), seat.getPrice());
            switch (payment.status()) {
                case DECLINED -> {
                    log.info("Payment for booking {} declined: {}", seat.getBookingId(), payment.reason());
                    seatReservationService.releaseDeclined(seat.getShowId(), seat.getSeatNumber(), seat.getBookingId());
                    return BookingStatus.FAILED;
                }
                case PENDING -> {
                    return BookingStatus.PENDING;
                }
                default -> newlyConfirmed = seatReservationService.confirmBooking(
                        seat.getShowId(), seat.getSeatNumber(), seat.getBookingId());
            }
        } catch (RuntimeException e) {
            log.error("Booking {} could not be settled and stays pending", seat.getBookingId(), e);
            return BookingStatus.PENDING;
        }
        if (newlyConfirmed) {
            notifyUser(seat);
        }
        return BookingStatus.CONFIRMED;
    }

    private void notifyUser(ShowSeatEntity seat) {
        try {
            bookingNotifier.bookingConfirmed(seat.getContactEmail(), seat.getBookingId(), seat.getShowId(), seat.getSeatNumber());
        } catch (RuntimeException e) {
            log.error("Booking {} is confirmed, but the notification failed", seat.getBookingId(), e);
        }
    }
}
