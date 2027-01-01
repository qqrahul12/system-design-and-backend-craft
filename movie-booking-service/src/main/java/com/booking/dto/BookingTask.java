package com.booking.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BookingTask {
    private String showId;
    private String seatNumber;
    private String userId;
    private String userEmail;

    // Set by checkout, whatever the caller supplied.
    private String bookingId;
    private BigDecimal amount;
    private BookingStatus status;
}
