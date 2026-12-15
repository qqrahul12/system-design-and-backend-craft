package com.skills.ai.patterns.template;

import com.skills.ai.outbox.OutboxService;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentGatewayAdapter;
import com.skills.ai.patterns.adapter.PaymentResult;
import com.skills.ai.patterns.strategy.PricingEngine;
import com.skills.ai.promo.PromoEvaluationRequest;
import com.skills.ai.promo.PromoEvaluationResult;
import com.skills.ai.promo.PromoService;
import com.skills.ai.telemetry.TraceCollectorService;
import com.skills.ai.telemetry.TraceRecord;
import com.skills.ai.telemetry.TraceSpan;
import com.skills.ai.ticket.DigitalTicket;
import com.skills.ai.ticket.TicketService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

/**
 * Template Method Pattern Concrete Subclass:
 * Implements movie ticket booking with distributed seat locks, HMAC pass issuance, and SSE notifications.
 */
@Slf4j
@Service
public class TicketOrderProcessor extends OrderProcessingTemplate<TicketOrderProcessor.TicketBookingRequest, DigitalTicket> {

    private final TicketService ticketService;
    private final PaymentAdapterRegistry adapterRegistry;
    private final PricingEngine pricingEngine;
    private final PromoService promoService;

    @Autowired(required = false)
    private OutboxService outboxService;

    @Autowired(required = false)
    private TraceCollectorService traceCollectorService;

    public record TicketBookingRequest(
            String movieTitle,
            String showTime,
            String format,
            String auditorium,
            List<String> seats,
            double basePrice,
            String promoCode
    ) {
        public TicketBookingRequest(
                String movieTitle,
                String showTime,
                String format,
                String auditorium,
                List<String> seats,
                double basePrice
        ) {
            this(movieTitle, showTime, format, auditorium, seats, basePrice, null);
        }
    }

    public TicketOrderProcessor(
            PaymentAdapterRegistry adapterRegistry,
            TicketService ticketService,
            PricingEngine pricingEngine,
            @Autowired(required = false) PromoService promoService
    ) {
        super(adapterRegistry.getAdapter("WALLET"));
        this.adapterRegistry = adapterRegistry;
        this.ticketService = ticketService;
        this.pricingEngine = pricingEngine;
        this.promoService = promoService;
    }

    @Override
    protected String generateOrderReference(TicketBookingRequest request) {
        return "BKG-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    @Override
    protected void validateRequest(TicketBookingRequest request) {
        if (request.seats() == null || request.seats().isEmpty()) {
            throw new IllegalArgumentException("Booking must include at least 1 selected seat");
        }
        if (request.movieTitle() == null || request.movieTitle().isBlank()) {
            throw new IllegalArgumentException("Movie title is required");
        }
    }

    @Override
    protected String acquireResourceLock(TicketBookingRequest request) {
        TicketService.SeatLock lock = ticketService.acquireSeatLock(request.movieTitle(), request.showTime(), request.seats());
        return lock.lockToken();
    }

    @Override
    protected PaymentGatewayAdapter resolvePaymentAdapter(String paymentMethod) {
        String resolved = (paymentMethod == null || paymentMethod.isBlank()) ? "WALLET" : paymentMethod;
        return adapterRegistry.getAdapter(resolved);
    }

    @Override
    protected double calculatePricing(TicketBookingRequest request) {
        double computed = pricingEngine.computeTicketPrice(request.basePrice(), request.format(), false);
        if (promoService != null && request.promoCode() != null && !request.promoCode().isBlank()) {
            PromoEvaluationResult eval = promoService.redeem(new PromoEvaluationRequest(
                    request.format(),
                    request.seats() != null ? request.seats().size() : 0,
                    computed,
                    request.promoCode(),
                    "VIP_PATRON"
            ));
            if (eval.valid()) {
                return eval.finalTotal();
            }
        }
        return computed;
    }

    @Override
    protected String getPaymentDescription(TicketBookingRequest request) {
        return String.format("%s (%s) Seats: %s", request.movieTitle(), request.format(), String.join(", ", request.seats()));
    }

    @Override
    protected DigitalTicket generateArtifact(TicketBookingRequest request, PaymentResult payment, String lockToken) {
        DigitalTicket dt = ticketService.issueTicket(
                request.movieTitle(),
                request.showTime(),
                request.format(),
                request.auditorium(),
                request.seats(),
                payment.amount()
        );
        if (lockToken != null) {
            ticketService.releaseSeatLock(lockToken);
        }
        return dt;
    }

    @Override
    protected void publishLifecycleEvent(DigitalTicket artifact) {
        log.info("[TicketOrderProcessor] Published lifecycle event for ticket: {}", artifact.ticketId());
    }

    @Override
    protected void onFailureRollback(TicketBookingRequest request, String lockToken, Exception error) {
        if (lockToken != null) {
            ticketService.releaseSeatLock(lockToken);
            log.info("[TicketOrderProcessor] Released distributed seat lock due to order failure: token={}", lockToken);
        }
        String sagaId = "SAGA-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        if (outboxService != null) {
            outboxService.enqueueEvent(
                    "SAGA",
                    sagaId,
                    "SAGA_COMPENSATED",
                    "usr-guest-anon",
                    java.util.Map.of("movieTitle", request.movieTitle(), "summary", "Released lock " + lockToken + ": " + error.getMessage()),
                    "SAGA:" + sagaId
            );
        }
        if (traceCollectorService != null) {
            String traceId = "tr-" + UUID.randomUUID().toString().substring(0, 8);
            traceCollectorService.recordTrace(new TraceRecord(
                    traceId,
                    "TicketOrderProcessor:SagaRollback",
                    java.time.Instant.now(),
                    8L,
                    "COMPENSATED",
                    1,
                    List.of(new TraceSpan(
                            traceId, "sp-rollback-1", null, "ReleaseSeatLock", "TicketOrderProcessor",
                            java.time.Instant.now(), 8L, "OK",
                            java.util.Map.of("lockToken", String.valueOf(lockToken), "error", String.valueOf(error.getMessage()))
                    ))
            ));
        }
    }
}
