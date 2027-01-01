package com.skills.ai.ticket;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.outbox.OutboxService;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.promo.PromoEvaluationRequest;
import com.skills.ai.promo.PromoEvaluationResult;
import com.skills.ai.promo.PromoService;
import com.skills.ai.remoteconfig.RemoteConfigService;
import com.skills.ai.web.ApiException;
import com.skills.ai.web.EventBroadcaster;
import com.skills.ai.web.LiveStreams;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class TicketServiceImpl implements TicketService {

    private static final Duration HOLD_TIME = Duration.ofMinutes(10);
    private static final String SELECT = "SELECT * FROM tickets ";

    private final JdbcTemplate jdbc;
    private final SeatReservations reservations;
    private final SeatPlan seatPlan;
    private final ScreeningService screenings;
    private final TicketOrderProcessor checkout;
    private final PaymentAdapterRegistry payments;
    private final PromoService promos;
    private final TicketSignatureService signatures;
    private final RemoteConfigService config;
    private final OutboxService outbox;
    private final EventBroadcaster<Map<String, Object>> broadcaster;

    @SuppressWarnings({"unchecked", "rawtypes"})
    TicketServiceImpl(JdbcTemplate jdbc, SeatReservations reservations, SeatPlan seatPlan, ScreeningService screenings,
                      TicketOrderProcessor checkout, PaymentAdapterRegistry payments, PromoService promos,
                      TicketSignatureService signatures, RemoteConfigService config, OutboxService outbox,  LiveStreams streams,
                      @Qualifier("seatEventsTopic") ChannelTopic topic) {
        this.jdbc = jdbc;
        this.reservations = reservations;
        this.seatPlan = seatPlan;
        this.screenings = screenings;
        this.checkout = checkout;
        this.payments = payments;
        this.promos = promos;
        this.signatures = signatures;
        this.config = config;
        this.outbox = outbox;
        this.broadcaster = streams.open(topic, (Class) Map.class);
    }

    @Override
    public Flux<Map<String, Object>> seatEvents() {
        return broadcaster.events();
    }

    @Override
    public Map<String, Object> seatMap(Screening s) {
        Map<String, Object> tiers = new LinkedHashMap<>();
        for (SeatPlan.Tier t : seatPlan.tiers()) {
            tiers.put(t.id(), Map.of("name", t.name(), "shortName", t.shortName(), "price", t.basePrice(), "description", t.description()));
        }
        List<SeatPlan.Seat> seats = seatPlan.seats(s.auditoriumId());
        List<String> sold = reservations.sold(s);
        List<String> held = reservations.held(s);
        List<String> free = seats.stream().map(SeatPlan.Seat::id).filter(id -> !sold.contains(id) && !held.contains(id)).toList();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("movieTitle", s.movieTitle());
        map.put("showDate", s.showDate());
        map.put("showTime", s.showTime());
        map.put("format", s.format());
        map.put("cinemaId", s.cinemaId());
        map.put("totalSeats", seats.size());
        map.put("seats", seats);
        map.put("occupiedSeats", sold);
        map.put("lockedSeats", held);
        map.put("bestSeats", seatPlan.bestTogether(s.auditoriumId(), free, 2));
        map.put("tierCatalog", tiers);
        return map;
    }

    @Override
    public Quote quote(UserProfile user, Screening screening, List<String> requested, String promoCode) {
        List<String> seats = seatPlan.validate(screening.auditoriumId(), requested);
        List<SeatPlan.Line> lines = seatPlan.price(screening, seats);
        BigDecimal subtotal = lines.stream().map(SeatPlan.Line::subtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (promoCode == null || promoCode.isBlank()) {
            return new Quote(lines, subtotal, BigDecimal.ZERO.setScale(2), subtotal, List.of(), List.of());
        }
        PromoEvaluationResult promo = promos.evaluate(new PromoEvaluationRequest(screening.format(), seats.size(),
                subtotal.doubleValue(), promoCode, user.role().name()));
        BigDecimal total = promo.valid() ? BigDecimal.valueOf(promo.finalTotal()).setScale(2, RoundingMode.HALF_UP) : subtotal;
        List<String> rejected = promo.valid() ? List.of()
                : promo.rejectedReasons().isEmpty() ? List.of("Unknown promo code") : promo.rejectedReasons();
        return new Quote(lines, subtotal, subtotal.subtract(total), total,
                promo.valid() ? promo.appliedPromos() : List.of(), rejected);
    }

    @Override
    @Transactional
    public SeatLock hold(UserProfile user, Screening screening, List<String> requested, String replaceToken) {
        screenings.requireOnSale(screening);
        List<String> seats = seatPlan.validate(screening.auditoriumId(), requested);
        List<String> previous = replaceToken == null || replaceToken.isBlank() ? List.of()
                : reservations.releaseHold(replaceToken, user.userId());
        String token = "LOCK-" + UUID.randomUUID();
        Instant expiresAt = Instant.now().plus(HOLD_TIME);
        reservations.hold(screening, seats, user.userId(), token, expiresAt);
        List<String> dropped = previous.stream().filter(s -> !seats.contains(s)).toList();
        if (!dropped.isEmpty()) publish("LOCK_RELEASED", screening, dropped);
        publish("LOCK_ACQUIRED", screening, seats);
        return new SeatLock(token, screening.movieTitle(), screening.showDate(), screening.showTime(), screening.format(),
                screening.cinemaId(), seats, expiresAt);
    }

    @Override
    @Transactional
    public boolean releaseHold(UserProfile user, String token) {
        if (token == null || token.isBlank()) return false;
        List<Screening> held = jdbc.query("SELECT DISTINCT movie_title, show_date, show_time, format, cinema_id "
                + "FROM seat_reservations WHERE lock_token = ? AND user_id = ?", (rs, i) -> new Screening(
                rs.getString(1), rs.getObject(2, LocalDate.class), rs.getString(3), rs.getString(4), rs.getString(5), null, null),
                token, user.userId());
        List<String> seats = reservations.releaseHold(token, user.userId());
        if (seats.isEmpty()) return false;
        publish("LOCK_RELEASED", held.get(0), seats);
        return true;
    }

    @Override
    @Transactional
    public int releaseAllHolds() {
        int released = reservations.releaseAllHolds();
        broadcaster.publish(Map.of("event", "ALL_LOCKS_RELEASED", "seats", List.of(), "timestamp", Instant.now().toString()));
        return released;
    }

    @Override
    public DigitalTicket purchase(UserProfile user, Screening screening, List<String> seats, String promoCode, PaymentMethod method) {
        if (method == null || method == PaymentMethod.CASH) throw ApiException.badRequest("Pay with WALLET or CARD.");
        screenings.requireOnSale(screening);
        DigitalTicket ticket = checkout.process(user,
                new TicketOrderProcessor.Order(screening, seatPlan.validate(screening.auditoriumId(), seats), promoCode), method);
        publish("TICKET_ISSUED", screening, ticket.seats());
        return ticket;
    }

    @Override
    public DigitalTicket get(UserProfile user, String ticketId) {
        return jdbc.query(SELECT + "WHERE ticket_id = ? AND user_id = ?", TicketServiceImpl::map, ticketId, user.userId())
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Ticket not found."));
    }

    @Override
    public List<DigitalTicket> listOwn(UserProfile user) {
        return jdbc.query(SELECT + "WHERE user_id = ? AND status <> 'CANCELLED' ORDER BY issued_at DESC LIMIT 200",
                TicketServiceImpl::map, user.userId());
    }

    @Override
    public List<DigitalTicket> listAll() {
        return jdbc.query(SELECT + "WHERE status <> 'CANCELLED' ORDER BY issued_at DESC LIMIT 500", TicketServiceImpl::map);
    }

    @Override
    @Transactional
    public Cancellation cancel(UserProfile user, String ticketId) {
        DigitalTicket ticket = jdbc.query(SELECT + "WHERE ticket_id = ? AND user_id = ? FOR UPDATE", TicketServiceImpl::map,
                ticketId, user.userId()).stream().findFirst().orElseThrow(() -> ApiException.notFound("Ticket not found."));
        if (!"ISSUED".equals(ticket.status())) {
            throw ApiException.conflict("CHECKED_IN".equals(ticket.status())
                    ? "This ticket has already been used." : "This ticket is already cancelled.");
        }
        int window = (int) config.getDouble("circuit.cancellation_window_hours", 2);
        if (screenings.startsWithin(ticket.showDate(), ticket.showTime(), window)) {
            throw ApiException.conflict("Tickets can be cancelled until " + window + " hours before the showing.");
        }
        jdbc.update("UPDATE tickets SET status = 'CANCELLED', cancelled_at = now() WHERE ticket_id = ?", ticketId);
        reservations.releaseTicket(ticketId);
        PaymentMethod method = PaymentMethod.valueOf(ticket.paymentMethod());
        if (ticket.totalPaid().signum() > 0) {
            String paymentRef = jdbc.queryForObject("SELECT payment_ref FROM tickets WHERE ticket_id = ?", String.class, ticketId);
            payments.get(method).refund(user.userId(), paymentRef, ticket.totalPaid(), "Cancelled ticket " + ticketId);
        }
        outbox.enqueueEvent("TICKET", ticketId, "TICKET_CANCELLED", user.userId(),
                Map.of("ticketId", ticketId, "refundedAmount", ticket.totalPaid(),
                        "summary", ticket.movieTitle() + " cancelled • $" + ticket.totalPaid() + " refunded"),
                "TICKET_CANCELLED:" + ticketId);
        publish("TICKET_CANCELLED", screeningOf(ticket), ticket.seats());
        return new Cancellation(true, ticket.totalPaid(), method.name(), "Reservation cancelled. $" + ticket.totalPaid()
                + (method == PaymentMethod.WALLET ? " is back in your CineCash wallet." : " was refunded to your card."));
    }

    @Override
    @Transactional
    public ValidationResult admit(String ticketId, String qrToken) {
        DigitalTicket ticket = jdbc.query(SELECT + "WHERE ticket_id = ? FOR UPDATE", TicketServiceImpl::map, ticketId)
                .stream().findFirst().orElse(null);
        if (ticket == null) return new ValidationResult(false, "INVALID_TICKET", "This ticket does not exist.", null);
        String prefix = ticketId + ".";
        boolean genuine = ticket.showDate() != null && qrToken != null && qrToken.startsWith(prefix)
                && signatures.verify(TicketOrderProcessor.signedContent(ticketId, screeningOf(ticket), ticket.seats()),
                qrToken.substring(prefix.length()));
        if (!genuine) return new ValidationResult(false, "SIGNATURE_TAMPERED", "The QR code is not genuine.", null);
        if ("CHECKED_IN".equals(ticket.status())) {
            return new ValidationResult(false, "ALREADY_CHECKED_IN", "Already used at " + ticket.checkedInAt() + ".", ticket);
        }
        if ("CANCELLED".equals(ticket.status())) {
            return new ValidationResult(false, "CANCELLED", "This ticket was cancelled and refunded.", ticket);
        }
        jdbc.update("UPDATE tickets SET status = 'CHECKED_IN', checked_in_at = now() WHERE ticket_id = ?", ticketId);
        DigitalTicket admitted = jdbc.query(SELECT + "WHERE ticket_id = ?", TicketServiceImpl::map, ticketId).get(0);
        return new ValidationResult(true, "ACCESS_GRANTED", "Welcome! " + ticket.movieTitle() + ", " + ticket.showDate() + " "
                + ticket.showTime() + ", seats " + String.join(", ", ticket.seats()) + ".", admitted);
    }

    private void publish(String event, Screening s, List<String> seats) {
        broadcaster.publish(Map.of("event", event, "movieTitle", s.movieTitle(), "showDate", s.showDate().toString(),
                "showTime", s.showTime(), "format", s.format(), "cinemaId", s.cinemaId(), "seats", seats,
                "timestamp", Instant.now().toString()));
    }

    private static Screening screeningOf(DigitalTicket t) {
        return new Screening(t.movieTitle(), t.showDate(), t.showTime(), t.format(), t.cinemaId(), null, t.auditorium());
    }

    private static DigitalTicket map(ResultSet rs, int row) throws SQLException {
        String seats = rs.getString("seats_csv");
        Timestamp issued = rs.getTimestamp("issued_at");
        Timestamp checkedIn = rs.getTimestamp("checked_in_at");
        return new DigitalTicket(rs.getString("ticket_id"), rs.getString("user_id"), rs.getString("movie_title"),
                rs.getObject("show_date", LocalDate.class), rs.getString("show_time"), rs.getString("format"),
                rs.getString("cinema_id"), rs.getString("auditorium"),
                seats == null || seats.isBlank() ? List.of()
                        : java.util.Arrays.stream(seats.split(",")).map(String::trim).collect(Collectors.toList()),
                rs.getBigDecimal("total_paid"), rs.getString("payment_method"), rs.getString("qr_payload"),
                rs.getString("status"), issued == null ? null : issued.toInstant(),
                checkedIn == null ? null : checkedIn.toInstant());
    }
}
