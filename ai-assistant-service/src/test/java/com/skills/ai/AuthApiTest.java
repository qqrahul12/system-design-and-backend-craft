package com.skills.ai;

import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AuthApiTest extends IntegrationTest {

    @Test
    void visitorIsAnonymousUntilSignedIn() {
        assertThat(anonymous().get("/api/v1/auth/me").body().get("role").asText()).isEqualTo("ANONYMOUS");
    }

    @ParameterizedTest
    @CsvSource({"X-Role,EXECUTIVE_ADMIN", "Authorization,Bearer EXECUTIVE_ADMIN"})
    void headersCannotGrantARole(String header, String value) {
        signedIn("EXECUTIVE_ADMIN", "ADMIN_ACCESS"); // a real administrator exists to be impersonated
        Reply r = anonymous().send("GET", "/api/v1/admin/circuit-breaker/status", null, Map.of(header, value));
        assertThat(r.status()).isEqualTo(401);
    }

    @Test
    void roleAloneCannotSignIn() {
        Client c = anonymous();
        assertThat(c.post("/api/v1/auth/login", Map.of("role", "EXECUTIVE_ADMIN")).status()).isEqualTo(401);
        assertThat(c.post("/api/v1/auth/switch-role", Map.of("role", "EXECUTIVE_ADMIN")).status()).isEqualTo(403);
        assertThat(c.get("/api/v1/auth/me").body().get("role").asText()).isEqualTo("ANONYMOUS");
    }

    @Test
    void twoUsersWithTheSameRoleStaySeparateAndLogoutIsPersonal() {
        Client a = patron();
        Client b = patron();
        assertThat(a.get("/api/v1/auth/me").body().get("userId").asText()).isEqualTo(a.userId);
        assertThat(b.get("/api/v1/auth/me").body().get("userId").asText()).isEqualTo(b.userId);

        b.post("/api/v1/auth/logout", Map.of());

        assertThat(b.get("/api/v1/auth/me").body().get("role").asText()).isEqualTo("ANONYMOUS");
        assertThat(a.get("/api/v1/auth/me").body().get("userId").asText()).isEqualTo(a.userId);
    }

    @Test
    void registrationCreatesALowPrivilegeAccount() {
        Client c = anonymous();
        Map<String, Object> form = Map.of("fullName", "New Person", "email", "new-" + System.nanoTime() + "@example.test",
                "password", PASSWORD, "role", "EXECUTIVE_ADMIN");
        Reply r = c.post("/api/v1/auth/register", form);
        assertThat(r.status()).isEqualTo(201);
        assertThat(r.body().get("role").asText()).isEqualTo("STANDARD_GUEST");
        assertThat(c.get("/api/v1/auth/me").body().get("fullName").asText()).isEqualTo("New Person");
        assertThat(anonymous().post("/api/v1/auth/register", form).status()).isEqualTo(409);
    }

    @Test
    void managerCannotCreateAnAdministrator() {
        Client manager = signedIn("CINEMA_MANAGER", "MANAGE_RBAC", "ADMIN_ACCESS");
        Reply r = manager.post("/api/v1/auth/users/batch", List.of(Map.of("userId", "usr-evil-" + System.nanoTime(),
                "fullName", "Evil", "email", "evil@example.test", "role", "EXECUTIVE_ADMIN", "discountRate", 0)));
        assertThat(r.status()).isEqualTo(403);
    }

    @Test
    void sessionCookieIsNotReadableByScripts() {
        Client c = patron();
        Reply r = anonymous().post("/api/v1/auth/login", Map.of("email", c.email, "password", PASSWORD));
        assertThat(r.raw().headers().firstValue("Set-Cookie").orElse("")).startsWith("cinemind_session=").contains("HttpOnly");
    }

    @Test
    void unknownWebsiteCannotCallTheApiWithCookies() {
        Client c = patron();
        Reply r = c.send("POST", "/api/v1/auth/logout", null, Map.of("Origin", "https://evil.example"));
        assertThat(r.status()).isEqualTo(403);
        assertThat(c.get("/api/v1/auth/me").body().get("userId").asText()).isEqualTo(c.userId);
    }

    @ParameterizedTest
    @CsvSource({
            "GET,/api/v1/tickets", "GET,/api/v1/concessions/orders", "POST,/api/v1/sessions",
            "GET,/api/v1/split/expenses", "GET,/api/v1/split/users", "POST,/api/v1/mcp", "POST,/api/v1/movies",
            "DELETE,/api/v1/movies/1", "POST,/api/v1/tickets/lock", "DELETE,/api/v1/tickets/TKT-1",
            "POST,/api/v1/concessions/orders/FB-1/status", "GET,/api/v1/does-not-exist"})
    void signedOutVisitorsGet401(String method, String path) {
        Object body = method.equals("POST") ? Map.of() : null;
        assertThat(anonymous().send(method, path, body, Map.of()).status()).isEqualTo(401);
    }

    @ParameterizedTest
    @CsvSource({"/api/v1/movies", "/api/v1/concessions/menu", "/api/v1/promos/active", "/api/v1/config", "/actuator/health",
            "/api/v1/movies/cinemas", "/api/v1/agents/roster"})
    void publicPagesStayOpen(String path) {
        assertThat(anonymous().get(path).status()).isEqualTo(200);
    }

    @Test
    void patronsCannotUseStaffOperations() {
        Client c = patron();
        assertThat(c.post("/api/v1/movies", Map.of("title", "x")).status()).isEqualTo(403);
        assertThat(c.post("/api/v1/concessions/orders/FB-1/status", Map.of("status", "PLATED")).status()).isEqualTo(403);
        assertThat(c.get("/api/v1/tickets?scope=all").status()).isEqualTo(403);
        assertThat(c.post("/api/v1/tickets/locks/release-all", Map.of()).status()).isEqualTo(403);
        Reply mcp = c.post("/api/v1/mcp", Map.of("jsonrpc", "2.0", "id", "1", "method", "tools/call",
                "params", Map.of("name", "ingest_current_year_movies", "arguments", Map.of())));
        assertThat(mcp.body().at("/result/error").asBoolean() || mcp.body().at("/result/isError").asBoolean()).isTrue();
    }

    @Test
    void permissionsDecideNotRoles() {
        Client manager = signedIn("CINEMA_MANAGER", "VIEW_BOX_OFFICE");
        assertThat(manager.get("/api/v1/admin/analytics").status()).isEqualTo(200);
        assertThat(signedIn("CINEMA_MANAGER", "ADMIN_ACCESS").get("/api/v1/admin/circuit-breaker/status").status()).isEqualTo(200);
        assertThat(manager.post("/api/v1/admin/circuit-breaker/toggle-stripe-failure", Map.of()).status()).isEqualTo(403);
        assertThat(signedIn("CINEMA_MANAGER", "MANAGE_THEATRE").get("/api/v1/admin/analytics").status()).isEqualTo(403);
    }
}
