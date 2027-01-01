package com.payment;

import com.jayway.jsonpath.JsonPath;
import com.payment.client.impl.SimulatedPaymentGatewayClient;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;

import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "payment.simulator.decline-above=1000")
@AutoConfigureMockMvc
class ChargeApiTest {

    @Autowired MockMvc mvc;
    @Autowired CircuitBreakerRegistry breakers;
    @Autowired SimulatedPaymentGatewayClient gateway;

    private CircuitBreaker breaker;

    @BeforeEach
    void gatewayIsHealthy() {
        outage(false);
        breaker = breakers.circuitBreaker("paymentGateway");
        breaker.reset();
    }

    @Test
    void chargesAndSaysThatTheGatewayIsSimulated() throws Exception {
        charge(newKey(), "B1", "12.30")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CAPTURED"))
                .andExpect(jsonPath("$.amount").value(12.30))
                .andExpect(jsonPath("$.provider").value("SIMULATED"));
    }

    @Test
    void repeatingAKeyReturnsTheFirstTransactionInsteadOfChargingAgain() throws Exception {
        String key = newKey();
        String first = transactionId(charge(key, "B1", "10.00"));
        assertEquals(first, transactionId(charge(key, "B1", "10.0")), "same amount, different scale");
        assertNotEquals(first, transactionId(charge(newKey(), "B1", "10.00")));
    }

    @Test
    void concurrentRequestsWithOneKeyChargeOnce() throws Exception {
        String key = newKey();
        Set<String> transactions = ConcurrentHashMap.newKeySet();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 20; i++) {
                executor.submit(() -> transactions.add(transactionId(charge(key, "B1", "10.00"))));
            }
        }
        assertEquals(1, transactions.size());
    }

    @Test
    void reusingAKeyForADifferentChargeIsRejected() throws Exception {
        String key = newKey();
        charge(key, "B1", "10.00").andExpect(status().isOk());
        charge(key, "B1", "99.00").andExpect(status().isUnprocessableEntity());
        charge(key, "B2", "10.00").andExpect(status().isUnprocessableEntity());
    }

    @Test
    void declineIsA402() throws Exception {
        charge(newKey(), "B1", "1000.01")
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.status").value("DECLINED"));
    }

    @Test
    void rejectsInvalidRequests() throws Exception {
        charge(null, "B1", "10.00").andExpect(status().isBadRequest());
        charge(newKey(), "B1", "0").andExpect(status().isBadRequest());
        charge(newKey(), "B1", "1.001").andExpect(status().isBadRequest());
        charge(newKey(), "", "10.00").andExpect(status().isBadRequest());
    }

    @Test
    void anOutageIsA503AndTheSameKeyCanBeRetriedOnceTheGatewayIsBack() throws Exception {
        String key = newKey();
        outage(true);
        charge(key, "B1", "10.00").andExpect(status().isServiceUnavailable());
        outage(false);
        charge(key, "B1", "10.00").andExpect(status().isOk());
    }

    @Test
    void repeatedOutagesOpenTheCircuit() throws Exception {
        outage(true);
        for (int i = 0; i < 5; i++) charge(newKey(), "B1", "10.00");
        assertEquals(CircuitBreaker.State.OPEN, breaker.getState());

        outage(false); // an open circuit still fails fast
        charge(newKey(), "B1", "10.00").andExpect(status().isServiceUnavailable());
    }

    private void outage(boolean value) {
        gateway.setSimulateOutage(value);
    }

    private ResultActions charge(String key, String bookingId, String amount) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/payments/charge").contentType(MediaType.APPLICATION_JSON)
                .content("{\"bookingId\":\"" + bookingId + "\",\"amount\":" + amount + "}");
        return mvc.perform(key == null ? request : request.header("Idempotency-Key", key));
    }

    private static String transactionId(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.transactionId");
    }

    private static String newKey() {
        return UUID.randomUUID().toString();
    }
}
