package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.idempotency.IdempotentPayment;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.ticket.DigitalTicket;
import com.skills.ai.ticket.Screening;
import com.skills.ai.ticket.ScreeningService;
import com.skills.ai.ticket.SeatPlan;
import com.skills.ai.ticket.TicketService;
import com.skills.ai.web.ApiException;
import com.skills.ai.web.LiveStreams;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/** Seat maps, holds, purchases and gate checks. Prices and owners always come from the server. */
@RestController
@RequestMapping("/api/v1/tickets")
@RequiredArgsConstructor
public class TicketController {

    public record SeatRequest(String movieTitle, LocalDate showDate, String showTime, String format, String cinemaId,
                              List<String> seats, String promoCode, String replaceLockToken, PaymentMethod paymentMethod) {}
    public record SeatPlanResponse(List<SeatPlan.Seat> seats, List<SeatPlan.Tier> tiers) {}
    public record UnlockRequest(String lockToken) {}
    public record ValidateRequest(String ticketId, String qrToken) {}

    private final TicketService tickets;
    private final ScreeningService screenings;
    private final SeatPlan seatPlan;
    private final AuthService auth;

    @GetMapping
    public List<DigitalTicket> list(@RequestParam(required = false) String scope) {
        UserProfile user = auth.requireAuthenticated();
        if (!"all".equals(scope)) return tickets.listOwn(user);
        if (!auth.hasPermission("VIEW_BOX_OFFICE") && !auth.hasPermission("SCAN_GATE_PASS")) {
            throw ApiException.forbidden("Only staff can see every ticket.");
        }
        // A QR code admits its bearer, so staff lists leave it out.
        return tickets.listAll().stream().map(TicketController::withoutQr).toList();
    }

    @GetMapping("/{id}")
    public DigitalTicket get(@PathVariable String id) {
        return tickets.get(auth.requireAuthenticated(), id);
    }

    @GetMapping("/seats")
    public Map<String, Object> seats(@RequestParam String movie, @RequestParam String showtime, @RequestParam String format,
                                     @RequestParam String cinemaId,
                                     @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return tickets.seatMap(screenings.resolve(movie, date, showtime, format, cinemaId));
    }

    /** The seats of an auditorium, and the tiers at their base price, before any format surcharge. */
    @GetMapping("/seat-plan")
    public SeatPlanResponse seatPlan(@RequestParam String auditoriumId) {
        return new SeatPlanResponse(seatPlan.seats(auditoriumId), seatPlan.tiers());
    }

    @GetMapping(value = "/seats/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<Map<String, Object>>> seatEvents() {
        return LiveStreams.sse("seat-update", tickets.seatEvents());
    }

    @PostMapping("/quote")
    public TicketService.Quote quote(@RequestBody SeatRequest r) {
        return tickets.quote(auth.getCurrentUser(), screening(r), r.seats(), r.promoCode());
    }

    @PostMapping("/lock")
    public TicketService.SeatLock lock(@RequestBody SeatRequest r) {
        return tickets.hold(auth.requireAuthenticated(), screening(r), r.seats(), r.replaceLockToken());
    }

    @PostMapping("/unlock")
    public Map<String, Object> unlock(@RequestBody UnlockRequest r) {
        return Map.of("released", tickets.releaseHold(auth.requireAuthenticated(), r.lockToken()));
    }

    @PostMapping("/locks/release-all")
    public Map<String, Object> releaseAll() {
        auth.requirePermission("MANAGE_THEATRE");
        return Map.of("released", tickets.releaseAllHolds());
    }

    @IdempotentPayment
    @PostMapping("/issue")
    public DigitalTicket issue(@RequestBody SeatRequest r) {
        return tickets.purchase(auth.requireAuthenticated(), screening(r), r.seats(), r.promoCode(), r.paymentMethod());
    }

    @DeleteMapping("/{id}")
    public TicketService.Cancellation cancel(@PathVariable String id) {
        return tickets.cancel(auth.requireAuthenticated(), id);
    }

    @PostMapping("/validate")
    public TicketService.ValidationResult validate(@RequestBody ValidateRequest r) {
        auth.requirePermission("SCAN_GATE_PASS");
        return tickets.admit(r.ticketId(), r.qrToken());
    }

    private Screening screening(SeatRequest r) {
        return screenings.resolve(r.movieTitle(), r.showDate(), r.showTime(), r.format(), r.cinemaId());
    }

    private static DigitalTicket withoutQr(DigitalTicket t) {
        return new DigitalTicket(t.ticketId(), t.userId(), t.movieTitle(), t.showDate(), t.showTime(), t.format(), t.cinemaId(),
                t.auditorium(), t.seats(), t.totalPaid(), t.paymentMethod(), null, t.status(), t.issuedAt(), t.checkedInAt());
    }
}
