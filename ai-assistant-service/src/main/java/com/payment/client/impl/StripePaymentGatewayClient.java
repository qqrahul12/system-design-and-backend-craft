package com.payment.client.impl;

import com.payment.client.PaymentGatewayClient;
import com.payment.dto.PaymentResponse;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.UUID;

/** Simulated Stripe gateway behind a circuit breaker. It never contacts Stripe. */
@Slf4j
@Service
public class StripePaymentGatewayClient implements PaymentGatewayClient {

    private volatile boolean simulateFailure;

    @Override
    public void setSimulateFailure(boolean simulateFailure) {
        this.simulateFailure = simulateFailure;
    }

    @Override
    public boolean isSimulateFailure() {
        return simulateFailure;
    }

    @Override
    @CircuitBreaker(name = "stripePaymentService", fallbackMethod = "unavailable")
    public PaymentResponse processPayment(String orderReference, BigDecimal amount) {
        if (simulateFailure) throw new IllegalStateException("Simulated gateway timeout");
        return new PaymentResponse(true, "TXN-SIM-" + UUID.randomUUID(), "Captured (simulated)");
    }

    @Override
    public void refundPayment(String transactionId, BigDecimal amount) {
        log.info("Simulated card refund of {} for {}", amount, transactionId);
    }

    @SuppressWarnings("unused") // called by Resilience4j
    private PaymentResponse unavailable(String orderReference, BigDecimal amount, Throwable cause) {
        log.warn("Card gateway unavailable for {}: {}", orderReference, cause.getMessage());
        return new PaymentResponse(false, null, "Gateway unavailable");
    }
}
