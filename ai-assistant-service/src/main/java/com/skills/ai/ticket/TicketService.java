package com.skills.ai.ticket;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.patterns.adapter.PaymentMethod;
import reactor.core.publisher.Flux;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public interface TicketService {

    record SeatLock(String lockToken, String movieTitle, LocalDate showDate, String showTime, String format,
                    String cinemaId, List<String> seats, Instant expiresAt) {}

    record Quote(List<SeatPlan.Line> items, BigDecimal subtotal, BigDecimal discount, BigDecimal total,
                 List<String> appliedPromos, List<String> rejectedReasons) {}

    record Cancellation(boolean success, BigDecimal refundedAmount, String refundMethod, String message) {}

    record ValidationResult(boolean valid, String code, String message, DigitalTicket ticket) {}

    Flux<Map<String, Object>> seatEvents();

    Map<String, Object> seatMap(Screening screening);

    Quote quote(UserProfile user, Screening screening, List<String> seats, String promoCode);

    /** Holds seats for ten minutes. {@code replaceToken} is the user's previous hold, released in the same step. */
    SeatLock hold(UserProfile user, Screening screening, List<String> seats, String replaceToken);

    boolean releaseHold(UserProfile user, String lockToken);

    int releaseAllHolds();

    /** Reserves, charges and issues in one transaction. */
    DigitalTicket purchase(UserProfile user, Screening screening, List<String> seats, String promoCode, PaymentMethod method);

    DigitalTicket get(UserProfile user, String ticketId);

    List<DigitalTicket> listOwn(UserProfile user);

    List<DigitalTicket> listAll();

    Cancellation cancel(UserProfile user, String ticketId);

    ValidationResult admit(String ticketId, String qrToken);
}
