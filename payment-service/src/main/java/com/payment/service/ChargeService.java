package com.payment.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.payment.client.PaymentGatewayClient;
import com.payment.dto.ChargeRequest;
import com.payment.dto.PaymentResponse;
import com.payment.dto.PaymentStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;

/**
 * Charges at most once per idempotency key.
 * <p>
 * Keys are kept in memory for 24 hours: they are lost on restart and not shared between instances.
 * A service that moves real money needs a durable store here.
 */
@Service
public class ChargeService {

    private final PaymentGatewayClient gateway;
    private final Cache<String, Attempt> attempts = Caffeine.newBuilder().expireAfterWrite(Duration.ofHours(24)).build();

    public ChargeService(PaymentGatewayClient gateway) {
        this.gateway = gateway;
    }

    public PaymentResponse charge(String idempotencyKey, ChargeRequest request) {
        Attempt mine = new Attempt(request.bookingId(), request.amount(), new CompletableFuture<>());
        Attempt earlier = attempts.asMap().putIfAbsent(idempotencyKey, mine);
        if (earlier != null) {
            if (!earlier.isFor(request)) {
                throw new IdempotencyKeyReusedException();
            }
            return await(earlier); // also covers a charge that is still running
        }
        try {
            PaymentResponse response = gateway.processPayment(request.bookingId(), request.amount());
            if (response.status() == PaymentStatus.UNAVAILABLE) {
                attempts.asMap().remove(idempotencyKey, mine);
            }
            mine.result().complete(response);
            return response;
        } catch (RuntimeException e) {
            attempts.asMap().remove(idempotencyKey, mine);
            mine.result().completeExceptionally(e);
            throw e;
        }
    }

    private static PaymentResponse await(Attempt attempt) {
        try {
            return attempt.result().join();
        } catch (CompletionException e) {
            throw new IllegalStateException("The concurrent charge with this key failed", e.getCause());
        }
    }

    private record Attempt(String bookingId, BigDecimal amount, CompletableFuture<PaymentResponse> result) {
        boolean isFor(ChargeRequest request) {
            return bookingId.equals(request.bookingId()) && amount.compareTo(request.amount()) == 0;
        }
    }
}
