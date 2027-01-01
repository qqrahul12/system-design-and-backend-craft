package com.booking.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/** Placeholder: writes to the log, sends no email. */
@Slf4j
@Component
public class LoggingBookingNotifier implements BookingNotifier {

    @Override
    public void bookingConfirmed(String email, String bookingId, String showId, String seatNumber) {
        log.info("Booking {} confirmed: show {}, seat {} (no email is sent)", bookingId, showId, seatNumber);
    }
}
