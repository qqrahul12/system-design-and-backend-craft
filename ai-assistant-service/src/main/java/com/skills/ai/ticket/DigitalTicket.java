package com.skills.ai.ticket;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record DigitalTicket(
        String ticketId,
        String userId,
        String movieTitle,
        LocalDate showDate,
        String showTime,
        String format,
        String cinemaId,
        String auditorium,
        List<String> seats,
        BigDecimal totalPaid,
        String paymentMethod,
        String qrPayload,
        String status, // ISSUED, CHECKED_IN, CANCELLED
        Instant issuedAt,
        Instant checkedInAt
) {}
