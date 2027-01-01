package com.booking.service;

public interface BookingNotifier {

    void bookingConfirmed(String email, String bookingId, String showId, String seatNumber);
}
