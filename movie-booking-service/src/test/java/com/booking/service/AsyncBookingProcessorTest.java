package com.booking.service;

import com.booking.MovieBookingApplication;
import com.booking.dto.BookingStatus;
import com.booking.dto.BookingTask;
import com.booking.dto.PaymentResult;
import com.booking.entity.SeatStatus;
import com.booking.entity.ShowSeatEntity;
import com.booking.repository.ShowSeatRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;

import java.math.BigDecimal;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@SpringBootTest(classes = MovieBookingApplication.class)
public class AsyncBookingProcessorTest {

    private static final String SHOW = "SHOW_7PM";
    private static final String SEAT = "B5";

    @Autowired AsyncBookingProcessor asyncBookingProcessor;
    @Autowired SeatReservationService seatReservationService;
    @Autowired SeatHoldSweeper sweeper;
    @Autowired ShowSeatRepository showSeatRepository;
    @MockBean PaymentGatewayClient paymentGatewayClient;
    @MockBean BookingNotifier bookingNotifier;

    @BeforeEach
    void aliceHoldsTheSeat() {
        showSeatRepository.deleteAll();
        showSeatRepository.save(ShowSeatEntity.builder()
                .id(SHOW + ":" + SEAT).showId(SHOW).seatNumber(SEAT).seatCategory("REGULAR")
                .status(SeatStatus.AVAILABLE).price(new BigDecimal("12.00")).build());
        seatReservationService.reserveShowSeatPessimistic(SHOW, SEAT, "alice");
    }

    @Test
    @DisplayName("Captured payment books the seat for its holder at the seat's price")
    void capturedPaymentBooksTheSeat() {
        paymentIs(PaymentResult.Status.CAPTURED);

        BookingTask task = taskFor("alice");
        task.setAmount(new BigDecimal("0.01")); // a client-supplied amount is ignored
        BookingTask result = asyncBookingProcessor.processBookingAsync(task).join();

        assertEquals(BookingStatus.CONFIRMED, result.getStatus());
        assertEquals(SeatStatus.BOOKED, seat().getStatus());
        assertEquals("alice", seat().getReservedBy());
        ArgumentCaptor<BigDecimal> amount = ArgumentCaptor.forClass(BigDecimal.class);
        verify(paymentGatewayClient).charge(eq(result.getBookingId()), amount.capture());
        assertEquals(0, new BigDecimal("12.00").compareTo(amount.getValue()));
        verify(bookingNotifier).bookingConfirmed("alice@example.com", result.getBookingId(), SHOW, SEAT);
    }

    @Test
    @DisplayName("Declined payment releases the seat")
    void declinedPaymentReleasesTheSeat() {
        paymentIs(PaymentResult.Status.DECLINED);

        assertEquals(BookingStatus.FAILED, checkout("alice").getStatus());

        assertEquals(SeatStatus.AVAILABLE, seat().getStatus());
        assertNull(seat().getReservedBy());
        verifyNoInteractions(bookingNotifier);
    }

    @Test
    @DisplayName("A failing notification does not release a paid seat")
    void notificationFailureKeepsThePaidSeat() {
        paymentIs(PaymentResult.Status.CAPTURED);
        doThrow(new IllegalStateException("SMTP down")).when(bookingNotifier).bookingConfirmed(any(), any(), any(), any());

        assertEquals(BookingStatus.CONFIRMED, checkout("alice").getStatus());
        assertEquals(SeatStatus.BOOKED, seat().getStatus());
    }

    @Test
    @DisplayName("Someone without the hold is neither charged nor able to release it")
    void strangerCannotTouchTheHold() {
        paymentIs(PaymentResult.Status.DECLINED);

        assertEquals(BookingStatus.FAILED, checkout("mallory").getStatus());
        seatReservationService.releaseHold(SHOW, SEAT, "mallory");

        verifyNoInteractions(paymentGatewayClient);
        assertEquals(SeatStatus.RESERVED, seat().getStatus());
        assertEquals("alice", seat().getReservedBy());
    }

    @Test
    @DisplayName("An expired hold can no longer be paid for")
    void expiredHoldIsNotCharged() {
        expireHold();
        assertEquals(BookingStatus.FAILED, checkout("alice").getStatus());
        verifyNoInteractions(paymentGatewayClient);
    }

    @Test
    @DisplayName("Unknown outcome keeps the seat; the sweeper settles it with the same booking id")
    void unknownOutcomeIsSettledLater() {
        paymentIs(PaymentResult.Status.PENDING);
        BookingTask result = checkout("alice");

        assertEquals(BookingStatus.PENDING, result.getStatus());
        expireHold();
        sweeper.releaseExpiredHolds();
        assertEquals(SeatStatus.PAYMENT_PENDING, seat().getStatus());
        assertThrows(RuntimeException.class, () -> seatReservationService.reserveShowSeatPessimistic(SHOW, SEAT, "bob"));

        sweeper.settlePendingPayments();
        verify(paymentGatewayClient, times(1)).charge(any(), any()); // too recent to retry

        paymentIs(PaymentResult.Status.CAPTURED);
        ShowSeatEntity pending = seat();
        pending.setPaymentStartedAt(Instant.now().minusSeconds(3600));
        showSeatRepository.save(pending);
        sweeper.settlePendingPayments();

        assertEquals(SeatStatus.BOOKED, seat().getStatus());
        verify(paymentGatewayClient, times(2)).charge(eq(result.getBookingId()), any());
        verify(bookingNotifier).bookingConfirmed("alice@example.com", result.getBookingId(), SHOW, SEAT);
    }

    @Test
    @DisplayName("Two checkouts of the same hold charge once")
    void doubleCheckoutChargesOnce() {
        paymentIs(PaymentResult.Status.CAPTURED);
        var first = asyncBookingProcessor.processBookingAsync(taskFor("alice"));
        var second = asyncBookingProcessor.processBookingAsync(taskFor("alice"));

        assertNotEquals(first.join().getStatus(), second.join().getStatus());
        verify(paymentGatewayClient, times(1)).charge(any(), any());
        assertEquals(SeatStatus.BOOKED, seat().getStatus());
    }

    private void paymentIs(PaymentResult.Status status) {
        when(paymentGatewayClient.charge(any(), any())).thenReturn(new PaymentResult(status, null, "test"));
    }

    private BookingTask checkout(String userId) {
        return asyncBookingProcessor.processBookingAsync(taskFor(userId)).join();
    }

    private static BookingTask taskFor(String userId) {
        return BookingTask.builder().showId(SHOW).seatNumber(SEAT).userId(userId).userEmail(userId + "@example.com").build();
    }

    private ShowSeatEntity seat() {
        return showSeatRepository.findByShowIdAndSeatNumber(SHOW, SEAT).orElseThrow();
    }

    private void expireHold() {
        ShowSeatEntity seat = seat();
        seat.setHoldExpiresAt(Instant.now().minusSeconds(1));
        showSeatRepository.save(seat);
    }
}
