package com.booking.service;

import com.booking.MovieBookingApplication;
import com.booking.dto.PaymentResult;
import com.sun.net.httpserver.HttpServer;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** The real client and circuit breaker configuration against a stubbed payment-service. */
@SpringBootTest(classes = MovieBookingApplication.class, properties = {
        "booking.payment.read-timeout=300ms",
        "resilience4j.circuitbreaker.instances.paymentService.waitDurationInOpenState=300ms"
})
public class PaymentCircuitBreakerTest {

    private static final BigDecimal AMOUNT = new BigDecimal("50.00");
    private static final String CAPTURED = "{\"status\":\"CAPTURED\",\"transactionId\":\"T-1\"}";

    private static HttpServer paymentService;
    private static final AtomicInteger requests = new AtomicInteger();
    private static volatile int status;
    private static volatile String body;
    private static volatile long delayMillis;
    private static volatile String lastIdempotencyKey;
    private static volatile String lastRequest;

    @DynamicPropertySource
    static void startStub(DynamicPropertyRegistry registry) throws IOException {
        paymentService = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        paymentService.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        paymentService.createContext("/api/payments/charge", exchange -> {
            requests.incrementAndGet();
            lastIdempotencyKey = exchange.getRequestHeaders().getFirst("Idempotency-Key");
            lastRequest = new String(exchange.getRequestBody().readAllBytes());
            try {
                Thread.sleep(delayMillis);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            byte[] bytes = body.getBytes();
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        paymentService.start();
        registry.add("booking.payment.base-url", () -> "http://127.0.0.1:" + paymentService.getAddress().getPort());
    }

    @AfterAll
    static void stopStub() {
        paymentService.stop(0);
    }

    @Autowired
    private PaymentGatewayClient paymentGatewayClient;

    @Autowired
    private CircuitBreakerRegistry circuitBreakerRegistry;

    private CircuitBreaker circuitBreaker;

    @BeforeEach
    void setUp() {
        respond(200, CAPTURED);
        delayMillis = 0;
        requests.set(0);
        circuitBreaker = circuitBreakerRegistry.circuitBreaker("paymentService");
        circuitBreaker.reset();
    }

    @Test
    @DisplayName("CLOSED: the charge reaches payment-service with the booking id as idempotency key")
    void testClosedState() {
        PaymentResult result = charge("BOOK-101");

        assertEquals(new PaymentResult(PaymentResult.Status.CAPTURED, "T-1", null), result);
        assertEquals("BOOK-101", lastIdempotencyKey);
        assertTrue(lastRequest.contains("\"amount\":50.00"), lastRequest);
        assertEquals(CircuitBreaker.State.CLOSED, circuitBreaker.getState());
    }

    @Test
    @DisplayName("Repeated 5xx open the circuit; the outcome is pending, never a success")
    void testTrippingToOpenStateAndFallback() {
        respond(503, "{}");
        for (int i = 0; i < 5; i++) {
            assertEquals(PaymentResult.Status.PENDING, charge("BOOK-" + i).status());
        }
        assertEquals(CircuitBreaker.State.OPEN, circuitBreaker.getState());

        assertEquals(PaymentResult.Status.PENDING, charge("BOOK-FAIL-FAST").status());
        assertEquals(5, requests.get(), "an open circuit must not call payment-service");
    }

    @Test
    @DisplayName("After the cooldown a trial call succeeds")
    void testTransitionToHalfOpenState() throws InterruptedException {
        respond(503, "{}");
        for (int i = 0; i < 5; i++) {
            charge("BOOK-" + i);
        }
        assertEquals(CircuitBreaker.State.OPEN, circuitBreaker.getState());

        Thread.sleep(400);
        respond(200, CAPTURED);

        assertEquals(PaymentResult.Status.CAPTURED, charge("BOOK-RECOVER").status());
        assertEquals(CircuitBreaker.State.HALF_OPEN, circuitBreaker.getState());
    }

    @Test
    @DisplayName("4xx is a decline and does not count as a failure of payment-service")
    void clientErrorIsADecline() {
        respond(402, "{\"status\":\"DECLINED\"}");
        for (int i = 0; i < 6; i++) {
            assertEquals(PaymentResult.Status.DECLINED, charge("BOOK-" + i).status());
        }
        assertEquals(CircuitBreaker.State.CLOSED, circuitBreaker.getState());
    }

    @Test
    @DisplayName("A slow payment-service times out and the outcome is pending")
    void timeoutIsPending() {
        delayMillis = 2000;
        long start = System.nanoTime();
        assertEquals(PaymentResult.Status.PENDING, charge("BOOK-SLOW").status());
        assertTrue(System.nanoTime() - start < 1_500_000_000L, "must give up before the server answers");
    }

    @Test
    @DisplayName("A 200 that does not confirm a capture is not treated as one")
    void unexpectedSuccessBodyIsPending() {
        respond(200, "{}");
        assertEquals(PaymentResult.Status.PENDING, charge("BOOK-ODD").status());
    }

    private PaymentResult charge(String bookingId) {
        return paymentGatewayClient.charge(bookingId, AMOUNT);
    }

    private static void respond(int newStatus, String newBody) {
        status = newStatus;
        body = newBody;
    }
}
