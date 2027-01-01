package com.skills.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AgentApiTest extends IntegrationTest {

    private Client vip() {
        return signedIn("VIP_PATRON", "BOOK_SEATS", "ORDER_FNB", "AGENT_ORCHESTRATE");
    }

    private JsonNode tool(Client c, String name, Map<String, Object> args) {
        return c.post("/api/v1/mcp", Map.of("jsonrpc", "2.0", "id", "1", "method", "tools/call",
                "params", Map.of("name", name, "arguments", args))).body().get("result");
    }

    private static boolean failed(JsonNode result) {
        return result.path("isError").asBoolean() || result.path("error").asBoolean();
    }

    private int tickets(Client c) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM tickets WHERE user_id = ?", Integer.class, c.userId);
    }

    @Test
    void theSwarmBuysRealSeatsAtTheRealPrice() {
        Client c = vip();
        fund(c, "100.00");
        JsonNode r = c.post("/api/v1/agents/orchestrate",
                Map.of("objective", "Book 2 IMAX seats for " + movie + " tomorrow at 4:00 PM and pay with my wallet")).body();
        assertThat(r.get("ticketId").asText()).as(r.toString()).startsWith("TKT-");
        assertThat(r.get("movieTitle").asText()).isEqualTo(movie);
        assertThat(r.get("showTime").asText()).isEqualTo("4:00 PM");
        assertThat(r.get("seats").toString()).isEqualTo("[\"C3\",\"C4\"]"); // the best-ranked free pair
        assertThat(balance(c)).isEqualByComparingTo(new java.math.BigDecimal("100.00").subtract(r.get("totalPaid").decimalValue()));
        assertThat(tickets(c)).isEqualTo(1);
    }

    @Test
    void withoutANamedFormatTheCheapestOneIsChosen() {
        Client c = vip();
        JsonNode r = c.post("/api/v1/agents/orchestrate", Map.of("objective", "Book 1 seat for " + movie + " tomorrow by card")).body();
        assertThat(r.get("totalPaid").decimalValue()).as(r.toString()).isEqualByComparingTo("24.50"); // no surcharge
        assertThat(r.get("auditorium").asText()).startsWith("Auditorium ");
    }

    @Test
    void nothingIsBoughtWithoutFundsOrWithoutBeingAsked() {
        Client c = vip();
        JsonNode poor = c.post("/api/v1/agents/orchestrate",
                Map.of("objective", "Book 2 seats for " + movie + " tomorrow with my wallet")).body();
        assertThat(poor.get("ticketId").isNull()).isTrue();
        assertThat(poor.get("totalPaid").isNull()).isTrue();
        JsonNode asking = c.post("/api/v1/agents/orchestrate", Map.of("objective", "Which times does " + movie + " play?")).body();
        assertThat(asking.get("ticketId").isNull()).isTrue();
        JsonNode unknown = c.post("/api/v1/agents/orchestrate", Map.of("objective", "Book 2 seats for Zyxwvut Qponml")).body();
        assertThat(unknown.get("ticketId").isNull()).isTrue();
        JsonNode budget = c.post("/api/v1/agents/orchestrate",
                Map.of("objective", "Book 2 seats for " + movie + " tomorrow under $20 by card")).body();
        assertThat(budget.get("ticketId").isNull()).isTrue();
        assertThat(tickets(c)).isZero();
    }

    @Test
    void watchingTheStreamNeverBuys() {
        Client c = vip();
        c.get("/api/v1/agents/orchestrate/stream?objective=Book+2+seats+for+" + movie.replace(" ", "+") + "+tomorrow+by+card");
        assertThat(tickets(c)).isZero();
    }

    @Test
    void toolsActAsTheCallerWithServerPrices() {
        Client c = vip();
        fund(c, "50.00");
        Map<String, Object> args = new java.util.HashMap<>(booking("WALLET", "A2"));
        args.put("seats", "A2");
        args.put("amount", 0.01);
        JsonNode r = tool(c, "process_payment", args);
        assertThat(failed(r)).as(r.toString()).isFalse();
        assertThat(balance(c)).isEqualByComparingTo("31.60");
        assertThat(failed(tool(c, "process_payment", args))).isTrue();
        JsonNode seats = tool(c, "check_seats", args);
        assertThat(seats.toString()).contains("29 of 30");
    }

    @Test
    void staffToolsAndUnknownToolsAreRefused() {
        Client c = vip();
        assertThat(failed(tool(c, "get_public_cinema_insights", Map.of()))).isTrue();
        assertThat(failed(tool(c, "pay_with_wallet", Map.of("amount", 5)))).isTrue();
        assertThat(anonymous().post("/api/v1/mcp", Map.of("method", "tools/list")).status()).isEqualTo(401);
    }

    @Test
    void reviewsAreNeverInvented() {
        Client c = vip();
        long id = jdbc.queryForObject("SELECT id FROM movies WHERE title = ?", Long.class, movie);
        JsonNode r = c.get("/api/v1/movies/" + id + "/reviews").body();
        assertThat(r.path("rottenTomatoes").isNull()).isTrue();
        assertThat(r.path("topCriticQuote").isNull()).isTrue();
        assertThat(tool(c, "get_movie_reviews", Map.of("movieTitle", movie)).toString()).doesNotContain("Variety", "88");
    }

    @Test
    void dashboardShowsOnlyMeasuredFigures() {
        Client admin = signedIn("EXECUTIVE_ADMIN", "ADMIN_ACCESS", "VIEW_BOX_OFFICE");
        jdbc.update("DELETE FROM tickets");
        jdbc.update("DELETE FROM concession_orders");
        JsonNode first = admin.post("/api/v1/admin/recommendations/generate", Map.of()).body();
        assertThat(first.toString()).doesNotContain("+$");
        JsonNode a = admin.get("/api/v1/admin/analytics").body();
        assertThat(a.at("/kpis/totalGrossRevenue").decimalValue()).isEqualByComparingTo("0");
        assertThat(a.at("/kpis/grossChangePct").isNull() || a.at("/kpis/grossChangePct").isMissingNode()).isTrue();
        assertThat(a.toString()).doesNotContain("8.4%", "72.4", "2.8x");
        assertThat(admin.post("/api/v1/admin/briefing", Map.of()).body().toString()).doesNotContain("98.4%", "Projected Lift");
    }
}
