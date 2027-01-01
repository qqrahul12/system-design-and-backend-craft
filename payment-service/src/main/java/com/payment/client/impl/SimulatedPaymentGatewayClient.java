package com.payment.client.impl;

import com.payment.client.PaymentGatewayClient;
import com.payment.dto.PaymentResponse;
import com.payment.dto.PaymentStatus;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Stands in for a real provider: no money moves. Charges succeed, except above
 * {@code payment.simulator.decline-above} (declined) or during a simulated outage.
 */
@Slf4j
@Service
public class SimulatedPaymentGatewayClient implements PaymentGatewayClient {

    private static final String PROVIDER = "SIMULATED";

    private final BigDecimal declineAbove;
    private volatile boolean simulateOutage;

    public SimulatedPaymentGatewayClient(@Value("${payment.simulator.decline-above}") BigDecimal declineAbove) {
        this.declineAbove = declineAbove;
    }

    public void setSimulateOutage(boolean simulateOutage) {
        this.simulateOutage = simulateOutage;
    }

    @CircuitBreaker(name = "paymentGateway", fallbackMethod = "unavailable")
    @Override
    public PaymentResponse processPayment(String bookingId, BigDecimal amount) {
        if (simulateOutage) {
            throw new IllegalStateException("Simulated gateway outage");
        }
        if (amount.compareTo(declineAbove) > 0) {
            return new PaymentResponse(PaymentStatus.DECLINED, null, bookingId, amount, "Amount is over the limit", PROVIDER);
        }
        return new PaymentResponse(PaymentStatus.CAPTURED, "SIM-" + UUID.randomUUID(), bookingId, amount,
                "Simulated capture", PROVIDER);
    }

    /** The simulator fails before it charges, so the caller may safely retry. */
    PaymentResponse unavailable(String bookingId, BigDecimal amount, Throwable cause) {
        log.warn("Payment gateway unavailable for booking {}: {}", bookingId, cause.getMessage());
        return new PaymentResponse(PaymentStatus.UNAVAILABLE, null, bookingId, amount, "Gateway unavailable, retry later", PROVIDER);
    }
}
