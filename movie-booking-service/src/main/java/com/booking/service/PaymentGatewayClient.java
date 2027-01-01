package com.booking.service;

import com.booking.dto.PaymentResult;
import io.github.resilience4j.circuitbreaker.annotation.CircuitBreaker;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;

@Service
@Slf4j
public class PaymentGatewayClient {

    private final RestClient restClient;

    public PaymentGatewayClient(@Value("${booking.payment.base-url}") String baseUrl,
                                @Value("${booking.payment.connect-timeout}") Duration connectTimeout,
                                @Value("${booking.payment.read-timeout}") Duration readTimeout) {
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(connectTimeout)
                .build());
        requestFactory.setReadTimeout(readTimeout);
        this.restClient = RestClient.builder().baseUrl(baseUrl).requestFactory(requestFactory).build();
    }

    /** Charges a booking. Safe to repeat: the booking id is the idempotency key. */
    @CircuitBreaker(name = "paymentService", fallbackMethod = "outcomeUnknown")
    public PaymentResult charge(String bookingId, BigDecimal amount) {
        try {
            ChargeResponse response = restClient.post()
                    .uri("/api/payments/charge")
                    .header("Idempotency-Key", bookingId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("bookingId", bookingId, "amount", amount))
                    .retrieve()
                    .body(ChargeResponse.class);
            if (response == null || !"CAPTURED".equals(response.status())) {
                throw new IllegalStateException("payment-service answered 2xx without a capture");
            }
            return new PaymentResult(PaymentResult.Status.CAPTURED, response.transactionId(), null);
        } catch (HttpClientErrorException e) {
            // payment-service is healthy and said no, so this does not count against the circuit.
            return new PaymentResult(PaymentResult.Status.DECLINED, null, "payment-service returned " + e.getStatusCode().value());
        }
    }

    PaymentResult outcomeUnknown(String bookingId, BigDecimal amount, Throwable cause) {
        log.warn("Payment outcome unknown for booking {}: {}", bookingId, cause.toString());
        return new PaymentResult(PaymentResult.Status.PENDING, null, "payment-service unavailable");
    }

    private record ChargeResponse(String status, String transactionId) {}
}
