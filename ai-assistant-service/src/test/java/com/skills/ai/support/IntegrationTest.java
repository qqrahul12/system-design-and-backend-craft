package com.skills.ai.support;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Drives the real HTTP API on disposable PostgreSQL and Redis containers.
 * Every datasource property is overridden here, so a developer's .env can never
 * point these tests at a shared database.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class IntegrationTest {

    protected static final String PASSWORD = "correct-horse-battery";
    private static final String PASSWORD_HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);

    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    static {
        POSTGRES.start();
        REDIS.start();
    }

    @DynamicPropertySource
    static void isolate(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username", POSTGRES::getUsername);
        r.add("spring.datasource.password", POSTGRES::getPassword);
        r.add("spring.data.redis.host", REDIS::getHost);
        r.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        r.add("spring.data.redis.username", () -> "");
        r.add("spring.data.redis.password", () -> "");
        r.add("spring.data.redis.ssl.enabled", () -> "false");
        r.add("ai.gemini.api-key", () -> "test");
        r.add("ai.groq.api-key", () -> "test");
        r.add("ai.gemini.base-url", FakeLlm.INSTANCE::url);
        r.add("ai.groq.base-url", FakeLlm.INSTANCE::url);
        r.add("ai.gemini.embedding-url", () -> FakeLlm.INSTANCE.url() + "/embed");
        r.add("cinemind.ticket.hmac-secret", () -> "integration-test-secret-0123456789abcdef");
    }

    @LocalServerPort
    protected int port;
    @Autowired
    protected JdbcTemplate jdbc;
    @Autowired
    private org.springframework.data.redis.core.StringRedisTemplate redis;
    protected final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();

    protected String movie;

    public record Reply(int status, JsonNode body, HttpResponse<String> raw) {}

    /** One browser: keeps its own session cookie. */
    public class Client {
        public String userId;
        public String email;
        String cookie;

        public String cookie() {
            return cookie;
        }


        public Reply get(String path) {
            return send("GET", path, null, Map.of());
        }

        public Reply delete(String path) {
            return send("DELETE", path, null, Map.of());
        }

        public Reply post(String path, Object body) {
            return send("POST", path, body, Map.of());
        }

        public Reply pay(String path, Object body) {
            return pay(path, body, UUID.randomUUID().toString());
        }

        public Reply pay(String path, Object body, String key) {
            return send("POST", path, body, Map.of("Idempotency-Key", key));
        }

        public Reply send(String method, String path, Object body, Map<String, String> headers) {
            try {
                var b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                        .header("Content-Type", "application/json")
                        .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
                headers.forEach(b::header);
                if (cookie != null) b.header("Cookie", cookie);
                var res = http.send(b.build(), HttpResponse.BodyHandlers.ofString());
                res.headers().firstValue("Set-Cookie").ifPresent(c -> cookie = c.split(";", 2)[0]);
                JsonNode node = null;
                try {
                    node = json.readTree(res.body());
                } catch (Exception notJson) {
                    // status is still asserted by the caller
                }
                return new Reply(res.statusCode(), node, res);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }
    }

    @BeforeEach
    void seedMovie() {
        FakeLlm.INSTANCE.refuse();
        movie = "Test Film " + UUID.randomUUID().toString().substring(0, 8);
        jdbc.update("INSERT INTO movies (id, title, genre, rating, year, price, status, showtimes, auditorium) "
                        + "VALUES (?, ?, 'Drama', 4.5, 2026, 16, 'NOW_SHOWING', '4:00 PM, 7:30 PM', 'Auditorium 1')",
                Math.abs(UUID.randomUUID().getMostSignificantBits() >> 12), movie);
        redis.delete("cinemind:cache:movies:all"); // the insert above goes around the catalog service
    }

    /** Opens an event stream, runs the trigger, and returns the first data line (null after the timeout). */
    protected String firstEvent(Client c, String path, Runnable trigger) {
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Accept", "text/event-stream");
        if (c.cookie != null) request.header("Cookie", c.cookie);
        try (HttpClient own = HttpClient.newHttpClient()) {
            var found = new java.util.concurrent.CompletableFuture<String>();
            var call = own.sendAsync(request.build(), HttpResponse.BodyHandlers.fromLineSubscriber(new java.util.concurrent.Flow.Subscriber<>() {
                public void onSubscribe(java.util.concurrent.Flow.Subscription s) { s.request(Long.MAX_VALUE); }
                public void onNext(String line) { if (line.startsWith("data:")) found.complete(line.substring(5)); }
                public void onError(Throwable t) { found.complete(null); }
                public void onComplete() { found.complete(null); }
            }));
            Thread.sleep(700); // headers only arrive with the first event, so there is nothing to wait for
            trigger.run();
            String line = found.completeOnTimeout(null, 8, java.util.concurrent.TimeUnit.SECONDS).join();
            call.cancel(true);
            own.shutdownNow();
            return line;
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    protected Client anonymous() {
        return new Client();
    }

    protected Client signedIn(String role, String... permissions) {
        Client c = new Client();
        c.userId = "usr-" + UUID.randomUUID().toString().substring(0, 12);
        c.email = c.userId + "@example.test";
        jdbc.update("INSERT INTO user_profiles (user_id, full_name, email, password_hash, role, permissions_csv) VALUES (?,?,?,?,?,?)",
                c.userId, "Test " + role, c.email, PASSWORD_HASH, role, String.join(",", permissions));
        Reply r = c.post("/api/v1/auth/login", Map.of("email", c.email, "password", PASSWORD));
        if (r.status() != 200) throw new IllegalStateException("login failed: " + r.status());
        return c;
    }

    protected Client patron() {
        return signedIn("STANDARD_GUEST", "BOOK_SEATS", "ORDER_FNB", "VIEW_TICKETS");
    }

    protected static String walletId(Client c) {
        return "WLT-" + c.userId.toUpperCase().replace("-", "_");
    }

    protected void fund(Client c, String amount) {
        jdbc.update("INSERT INTO wallets (wallet_id, currency, balance) VALUES (?, 'USD', ?) "
                + "ON CONFLICT (wallet_id) DO UPDATE SET balance = EXCLUDED.balance", walletId(c), new BigDecimal(amount));
    }

    protected BigDecimal balance(Client c) {
        List<BigDecimal> b = jdbc.queryForList("SELECT balance FROM wallets WHERE wallet_id = ?", BigDecimal.class, walletId(c));
        return b.isEmpty() ? BigDecimal.ZERO.setScale(2) : b.get(0).setScale(2);
    }

    protected Map<String, Object> booking(String method, String... seats) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("movieTitle", movie);
        m.put("showDate", LocalDate.now().plusDays(2).toString());
        m.put("showTime", "7:30 PM");
        m.put("format", "IMAX 70mm");
        m.put("cinemaId", "flagship-lincoln");
        m.put("seats", List.of(seats));
        m.put("paymentMethod", method);
        return m;
    }
}
