package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.idempotency.IdempotentPayment;
import com.skills.ai.outbox.OutboxService;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentGatewayAdapter;
import com.skills.ai.patterns.adapter.PaymentResult;
import com.skills.ai.promo.PromoEvaluationRequest;
import com.skills.ai.promo.PromoEvaluationResult;
import com.skills.ai.promo.PromoService;
import com.skills.ai.telemetry.TraceCollectorService;
import com.skills.ai.telemetry.TraceRecord;
import com.skills.ai.telemetry.TraceSpan;
import com.skills.ai.ticket.DigitalTicket;
import com.skills.ai.ticket.TicketService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * REST Controller for issuing digital passes and auditorium gate scanning validation.
 * Uses PaymentAdapterRegistry (Adapter / Strategy Pattern) to polymorphically authorize payments
 * without hardcoding payment method branches or coupling to specific wallet services.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/tickets")
@RequiredArgsConstructor
public class TicketController {

    private final TicketService ticketService;
    private final AuthService authService;
    private final PaymentAdapterRegistry paymentAdapterRegistry;

    @Autowired(required = false)
    private PromoService promoService;

    @Autowired(required = false)
    private OutboxService outboxService;

    @Autowired(required = false)
    private TraceCollectorService traceCollectorService;

    @GetMapping
    public List<DigitalTicket> listTickets() {
        return ticketService.listTickets();
    }

    @GetMapping("/{id}")
    public ResponseEntity<DigitalTicket> getTicket(@PathVariable String id) {
        return ticketService.getTicket(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/seats")
    public ResponseEntity<Map<String, Object>> getAuditoriumSeats(
            @RequestParam(required = false) String movie,
            @RequestParam(required = false) String showtime,
            @RequestParam(required = false) String format,
            @RequestParam(required = false) String auditorium,
            @RequestParam(required = false) String date
    ) {
        return ResponseEntity.ok(ticketService.getAuditoriumSeats(movie, showtime, format, auditorium, date));
    }

    @GetMapping(value = "/seats/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<Map<String, Object>>> streamSeatEvents() {
        return ticketService.getSeatEvents()
                .map(data -> ServerSentEvent.<Map<String, Object>>builder()
                        .event("seat-update")
                        .data(data)
                        .build());
    }

    @PostMapping("/lock")
    public ResponseEntity<TicketService.SeatLock> acquireSeatLock(@RequestBody Map<String, Object> req) {
        String movie = (String) req.get("movieTitle");
        String showtime = (String) req.get("showTime");
        @SuppressWarnings("unchecked")
        List<String> seats = (List<String>) req.get("seats");
        if (movie == null || movie.isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "movieTitle is required");
        }
        if (showtime == null || showtime.isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "showTime is required");
        }
        if (seats == null || seats.isEmpty()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "seats are required");
        }
        return ResponseEntity.ok(ticketService.acquireSeatLock(movie, showtime, seats));
    }

    @PostMapping("/unlock")
    public ResponseEntity<Map<String, Object>> releaseSeatLock(@RequestBody Map<String, String> req) {
        String lockToken = req.get("lockToken");
        boolean released = ticketService.releaseSeatLock(lockToken);
        return ResponseEntity.ok(Map.of("released", released, "lockToken", lockToken != null ? lockToken : ""));
    }

    @IdempotentPayment
    @PostMapping("/issue")
    public DigitalTicket issueTicket(@RequestBody Map<String, Object> req) {
        String movie = (String) req.get("movieTitle");
        String showTime = (String) req.getOrDefault("showTime", "7:00 PM");
        String format = (String) req.getOrDefault("format", "Standard Digital");
        String auditorium = (String) req.getOrDefault("auditorium", "");
        @SuppressWarnings("unchecked")
        List<String> seats = (List<String>) req.get("seats");
        if (movie == null || movie.isBlank()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "movieTitle is required");
        }
        if (seats == null || seats.isEmpty()) {
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST, "seats are required");
        }
        double amount = req.containsKey("totalPaid") ? ((Number) req.get("totalPaid")).doubleValue() : 0.0;
        String promoCode = req.get("promoCode") != null ? String.valueOf(req.get("promoCode")) : "";
        boolean clientAdjustedTotal = Boolean.TRUE.equals(req.get("promoAlreadyApplied"));
        double evalSubtotal = req.containsKey("originalSubtotal") && req.get("originalSubtotal") != null
                ? ((Number) req.get("originalSubtotal")).doubleValue()
                : amount;
        if (promoService != null && !promoCode.isBlank() && evalSubtotal > 0) {
            String role = authService.getCurrentUser().role().name();
            PromoEvaluationResult promoRes = promoService.redeem(
                    new PromoEvaluationRequest(format, seats.size(), evalSubtotal, promoCode, role)
            );
            if (!clientAdjustedTotal && promoRes.valid()) {
                amount = promoRes.finalTotal();
            }
        }
        java.time.Instant issuedAt = null;
        if (req.containsKey("issuedAt") && req.get("issuedAt") != null) {
            try {
                issuedAt = java.time.Instant.parse(req.get("issuedAt").toString());
            } catch (Exception ignored) {}
        }

        String paymentMethod = (String) req.getOrDefault("paymentMethod", "");
        if (paymentMethod != null && !paymentMethod.isBlank() && amount > 0 && paymentAdapterRegistry != null) {
            PaymentGatewayAdapter adapter = paymentAdapterRegistry.getAdapter(paymentMethod);
            PaymentResult payment = adapter.processPayment(movie, amount, "Theatrical pass: " + movie + " (" + String.join(", ", seats) + ")");
            if (!payment.success()) {
                throw new IllegalStateException("Payment authorization failed: " + payment.message());
            }
            try {
                return ticketService.issueTicket(movie, showTime, format, auditorium, seats, amount, issuedAt);
            } catch (Exception e) {
                adapter.refundPayment(payment.transactionId(), amount, "Automated rollback: ticket issuance failed for " + movie);
                recordSagaCompensation(movie, seats, amount, e.getMessage());
                throw e;
            }
        }

        return ticketService.issueTicket(movie, showTime, format, auditorium, seats, amount, issuedAt);
    }

    @PostMapping("/validate")
    public ResponseEntity<TicketService.ValidationResult> validateGatePass(@RequestBody Map<String, String> req) {
        authService.requirePermission("SCAN_GATE_PASS");
        String ticketId = req.get("ticketId");
        String qrToken = req.get("qrToken");
        TicketService.ValidationResult result = ticketService.validateGatePass(ticketId, qrToken);
        return ResponseEntity.ok(result);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> cancelTicket(@PathVariable String id) {
        Optional<DigitalTicket> ticketOpt = ticketService.getTicket(id);
        if (ticketOpt.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        DigitalTicket ticket = ticketOpt.get();
        boolean removed = ticketService.deleteTicket(id);
        if (removed) {
            if (paymentAdapterRegistry != null && ticket.totalPaid() > 0) {
                PaymentGatewayAdapter adapter = paymentAdapterRegistry.getAdapter("WALLET");
                adapter.refundPayment(id, ticket.totalPaid(), "Automated refund for cancelled pass " + id);
            }
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "refundedAmount", ticket.totalPaid(),
                    "message", "Reservation cancelled and $" + ticket.totalPaid() + " refunded to CineCash wallet"
            ));
        }
        return ResponseEntity.notFound().build();
    }

    private void recordSagaCompensation(String movie, List<String> seats, double amount, String reason) {
        String userId = authService.getCurrentUser() != null ? authService.getCurrentUser().userId() : "usr-guest-anon";
        String ref = "SAGA-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        if (outboxService != null) {
            outboxService.enqueueEvent(
                    "SAGA",
                    ref,
                    "SAGA_COMPENSATED",
                    userId,
                    Map.of("movieTitle", movie, "seats", seats, "refundedAmount", amount,
                           "summary", String.format("Compensated $%.2f refund for %s (%s): %s", amount, movie, String.join(", ", seats), reason)),
                    "SAGA_COMPENSATED:" + ref
            );
        }
        if (traceCollectorService != null) {
            String traceId = "tr-" + java.util.UUID.randomUUID().toString().substring(0, 8);
            traceCollectorService.recordTrace(new TraceRecord(
                    traceId,
                    "SagaCompensation:TicketRollback",
                    java.time.Instant.now(),
                    14L,
                    "COMPENSATED",
                    1,
                    List.of(new TraceSpan(
                            traceId,
                            "sp-saga-1",
                            null,
                            "CompensatePayment & ReleaseLock",
                            "TicketController/Saga",
                            java.time.Instant.now(),
                            14L,
                            "OK",
                            Map.of("movie", movie, "refunded", amount, "reason", String.valueOf(reason))
                    ))
            ));
        }
    }
}
