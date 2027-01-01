package com.booking.ratelimit;

import com.booking.ratelimit.filter.RateLimitingFilter;
import com.booking.config.RateLimiterConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = {RateLimitingFilterTest.TestConfig.class, RateLimitingFilter.class, RateLimiterConfig.class},
        properties = {
                "booking.rate-limit.trusted-proxies=10.0.0.1,10.0.0.2",
                "booking.rate-limit.refill-per-second=0.001" // a slow machine must not earn an extra request
        })
@AutoConfigureMockMvc
public class RateLimitingFilterTest {

    private static final String PROXY = "10.0.0.1";

    @SpringBootApplication
    @RestController
    static class TestConfig {
        @GetMapping("/api/test-rate-limit")
        public String testEndpoint() {
            return "SUCCESS";
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("The 11th request of a client gets 429")
    void testRateLimitingFilterThrottling() throws Exception {
        exhaust("192.0.2.1", null);
        mockMvc.perform(from("192.0.2.1", null))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error").value("Too Many Requests"))
                .andExpect(jsonPath("$.message").value("Rate limit exceeded. Please try again later."));
    }

    @Test
    @DisplayName("A direct client cannot escape its limit by inventing X-Forwarded-For values")
    void forwardedHeaderOfAnUntrustedPeerIsIgnored() throws Exception {
        exhaust("192.0.2.2", null);
        assertEquals(429, statusOf("192.0.2.2", "203.0.113.99"));
    }

    @Test
    @DisplayName("Clients behind a trusted proxy are limited separately")
    void forwardedHeaderOfATrustedProxyIsUsed() throws Exception {
        exhaust(PROXY, "203.0.113.1");
        assertEquals(429, statusOf(PROXY, "203.0.113.1"));
        assertEquals(200, statusOf(PROXY, "203.0.113.2"));
    }

    @Test
    @DisplayName("Entries the client put in front of the chain are ignored, trusted hops are skipped")
    void usesTheLastHopThatIsNotATrustedProxy() throws Exception {
        exhaust(PROXY, "203.0.113.3, 10.0.0.2");
        assertEquals(429, statusOf(PROXY, "1.2.3.4, 203.0.113.3, 10.0.0.2"));
    }

    private void exhaust(String peer, String forwardedFor) throws Exception {
        for (int i = 0; i < 10; i++) {
            assertEquals(200, statusOf(peer, forwardedFor));
        }
    }

    private int statusOf(String peer, String forwardedFor) throws Exception {
        return mockMvc.perform(from(peer, forwardedFor)).andReturn().getResponse().getStatus();
    }

    private static MockHttpServletRequestBuilder from(String peer, String forwardedFor) {
        MockHttpServletRequestBuilder request = get("/api/test-rate-limit").with(r -> {
            r.setRemoteAddr(peer);
            return r;
        });
        return forwardedFor == null ? request : request.header("X-Forwarded-For", forwardedFor);
    }
}
