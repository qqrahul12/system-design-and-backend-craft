package com.skills.ai.ticket;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.outbox.OutboxService;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.patterns.template.OrderProcessingTemplate;
import com.skills.ai.promo.PromoEvaluationRequest;
import com.skills.ai.promo.PromoEvaluationResult;
import com.skills.ai.promo.PromoService;
import com.skills.ai.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The ticket purchase steps for {@link OrderProcessingTemplate}. */
@Component
class TicketOrderProcessor extends OrderProcessingTemplate<TicketOrderProcessor.Order, DigitalTicket> {

    record Order(Screening screening, List<String> seats, String promoCode) {}

    private final JdbcTemplate jdbc;
    private final SeatReservations reservations;
    private final SeatPlan seatPlan;
    private final PromoService promos;
    private final TicketSignatureService signatures;
    private final OutboxService outbox;

    TicketOrderProcessor(PaymentAdapterRegistry payments, TransactionTemplate transaction, JdbcTemplate jdbc,
                         SeatReservations reservations, SeatPlan seatPlan, PromoService promos,
                         TicketSignatureService signatures, OutboxService outbox) {
        super(payments, transaction);
        this.jdbc = jdbc;
        this.reservations = reservations;
        this.seatPlan = seatPlan;
        this.promos = promos;
        this.signatures = signatures;
        this.outbox = outbox;
    }

    @Override
    protected String newReference() {
        return "TKT-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16).toUpperCase();
    }

    @Override
    protected void reserve(UserProfile buyer, String ticketId, Order order) {
        reservations.sell(order.screening(), order.seats(), buyer.userId(), ticketId);
    }

    @Override
    protected BigDecimal price(UserProfile buyer, Order order) {
        BigDecimal subtotal = seatPlan.price(order.seats(), order.screening().format()).stream()
                .map(SeatPlan.Line::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (order.promoCode() == null || order.promoCode().isBlank()) return subtotal;
        PromoEvaluationResult promo = promos.redeem(new PromoEvaluationRequest(order.screening().format(),
                order.seats().size(), subtotal.doubleValue(), order.promoCode(), buyer.role().name()));
        if (!promo.valid()) throw ApiException.conflict("This promo code cannot be used for this booking.");
        return BigDecimal.valueOf(promo.finalTotal()).setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    protected String describe(Order order) {
        return order.screening().movieTitle() + " (" + String.join(", ", order.seats()) + ")";
    }

    @Override
    protected DigitalTicket record(UserProfile buyer, String ticketId, Order order, BigDecimal amount,
                                   PaymentMethod method, String paymentReference) {
        Screening s = order.screening();
        String signature = signatures.sign(signedContent(ticketId, s, order.seats()));
        String qr = ticketId + "." + signature;
        Instant now = Instant.now();
        jdbc.update("INSERT INTO tickets (ticket_id, user_id, movie_title, show_date, show_time, format, cinema_id, auditorium, "
                        + "seats_csv, total_paid, payment_method, payment_ref, qr_payload, signature, status, issued_at) "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', ?)",
                ticketId, buyer.userId(), s.movieTitle(), s.showDate(), s.showTime(), s.format(), s.cinemaId(), s.auditorium(),
                String.join(",", order.seats()), amount, method.name(), paymentReference, qr, signature, Timestamp.from(now));
        outbox.enqueueEvent("TICKET", ticketId, "TICKET_ISSUED", buyer.userId(),
                Map.of("ticketId", ticketId, "movieTitle", s.movieTitle(), "seats", order.seats(), "totalPaid", amount,
                        "summary", s.movieTitle() + " • " + s.showDate() + " " + s.showTime() + " • Seats "
                                + String.join(", ", order.seats()) + " • $" + amount),
                "TICKET_ISSUED:" + ticketId);
        return new DigitalTicket(ticketId, buyer.userId(), s.movieTitle(), s.showDate(), s.showTime(), s.format(), s.cinemaId(),
                s.auditorium(), order.seats(), amount, method.name(), qr, "ISSUED", now, null);
    }

    static String signedContent(String ticketId, Screening s, List<String> seats) {
        return String.join("|", ticketId, s.movieTitle(), s.showDate().toString(), s.showTime(), s.format(), s.cinemaId(),
                String.join(",", seats));
    }
}
