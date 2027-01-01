package com.skills.ai;

import com.skills.ai.outbox.OutboxService;
import com.skills.ai.support.FakeLlm;
import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;

import static org.assertj.core.api.Assertions.assertThat;

class EventsAndAiApiTest extends IntegrationTest {

    @Autowired
    OutboxService outbox;

    private static void eventually(Callable<Boolean> check) throws Exception {
        for (int i = 0; i < 60; i++) {
            if (check.call()) return;
            Thread.sleep(250);
        }
        throw new AssertionError("did not happen within 15 seconds");
    }

    private String event(String user, String status, String extraColumns, String extraValues) {
        String id = "OUT-" + UUID.randomUUID();
        jdbc.update("INSERT INTO outbox_events (event_id, aggregate_type, aggregate_id, event_type, user_id, payload_json, "
                + "idempotency_key, status" + extraColumns + ") VALUES (?, 'TICKET', 'T', 'TICKET_ISSUED', ?, '{}', ?, ?" + extraValues + ")",
                id, user, id, status);
        return id;
    }

    private String status(String id) {
        return jdbc.queryForObject("SELECT status FROM outbox_events WHERE event_id = ?", String.class, id);
    }

    @Test
    void anEventLeftBehindByACrashedWorkerIsDelivered() throws Exception {
        Client c = patron();
        String id = event(c.userId, "PROCESSING", ", claimed_at", ", now() - interval '1 hour'");
        eventually(() -> "DISPATCHED".equals(status(id)));
        assertThat(c.get("/api/v1/notifications").body()).hasSize(1);
    }

    @Test
    void redeliveryDoesNotDuplicateTheNotification() throws Exception {
        Client c = patron();
        String id = event(c.userId, "PENDING", "", "");
        eventually(() -> "DISPATCHED".equals(status(id)));
        jdbc.update("UPDATE outbox_events SET status = 'PENDING' WHERE event_id = ?", id);
        eventually(() -> "DISPATCHED".equals(status(id)));
        assertThat(c.get("/api/v1/notifications").body()).hasSize(1);
    }

    @Test
    void onlyDeadLettersCanBeRetried() {
        String sent = event("nobody", "DISPATCHED", "", "");
        assertThat(outbox.retryDeadLetterEvent(sent)).isFalse();
        assertThat(status(sent)).isEqualTo("DISPATCHED");
        assertThat(outbox.retryDeadLetterEvent(event("nobody", "FAILED_DLQ", "", ""))).isTrue();
    }

    @Test
    void liveSeatUpdatesKeepWorkingAfterTheLastViewerLeaves() {
        Client c = patron();
        for (String seat : new String[]{"A1", "A2", "A3"}) {
            String event = firstEvent(c, "/api/v1/tickets/seats/stream", () -> c.post("/api/v1/tickets/lock", booking("CARD", seat)));
            assertThat(event).contains(seat, movie);
        }
    }

    /** Browsers show the stream as connected only once the response has started. */
    @Test
    void liveStreamsOpenBeforeTheFirstEvent() throws Exception {
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://localhost:" + port + "/api/v1/tickets/seats/stream")).build();
        var client = java.net.http.HttpClient.newHttpClient();
        var response = client.sendAsync(request, java.net.http.HttpResponse.BodyHandlers.ofInputStream()).get(3, java.util.concurrent.TimeUnit.SECONDS);
        assertThat(response.statusCode()).isEqualTo(200);
        response.body().close();
        client.shutdownNow();
    }

    @Test
    void foodOrderUpdatesReachOnlyTheirOwner() {
        jdbc.update("INSERT INTO concession_items (id, name, category, price) VALUES ('t-sse','Tea','BEVERAGES',3) ON CONFLICT (id) DO NOTHING");
        Client owner = patron();
        Runnable order = () -> owner.pay("/api/v1/concessions/order", Map.of("items",
                java.util.List.of(Map.of("id", "t-sse", "quantity", 1)), "deliverySeat", "C3", "paymentMethod", "CARD"));
        assertThat(firstEvent(owner, "/api/v1/concessions/orders/stream", order)).contains("PREPARING");
        assertThat(firstEvent(patron(), "/api/v1/concessions/orders/stream", order)).isNull();
    }

    @Test
    void anOutageMessageIsNotServedFromTheCacheLater() {
        Map<String, Object> q = Map.of("message", "What is on? " + UUID.randomUUID());
        assertThat(anonymous().post("/api/v1/chat", q).body().toString()).contains("unavailable");
        FakeLlm.INSTANCE.answerWith("Plenty of films");
        assertThat(anonymous().post("/api/v1/chat", q).body().toString()).contains("Plenty of films");
    }

    @Test
    void cardNumbersNeverReachTheModel() {
        FakeLlm.INSTANCE.answerWith("ok");
        anonymous().post("/api/v1/chat", Map.of("message", "Charge 4242 4242 4242 4242 or 4111111111111111 please " + UUID.randomUUID()));
        String sent = String.join("\n", FakeLlm.INSTANCE.received);
        assertThat(sent).contains("REDACTED").doesNotContain("4242 4242", "4111111111111111");
    }

    @Test
    void knowledgeIsNotIndexedOrInventedWhenEmbeddingsFail() {
        Client admin = signedIn("EXECUTIVE_ADMIN", "RAG_INGESTION");
        Map<String, Object> doc = Map.of("title", "Policy " + UUID.randomUUID(), "content", "Water is allowed.", "chunkSize", 200);
        assertThat(admin.post("/api/v1/rag/ingest", doc).status()).isEqualTo(503);
        String offline = anonymous().post("/api/v1/rag/query", Map.of("question", "refunds?", "topK", 2)).body().toString();
        assertThat(offline).doesNotContain("100% refund");

        FakeLlm.INSTANCE.answerWith("Yes, water is allowed.");
        assertThat(admin.post("/api/v1/rag/ingest", doc).status()).isEqualTo(200);
        assertThat(anonymous().post("/api/v1/rag/query", Map.of("question", "water?", "topK", 2)).body().get("answer").asText())
                .isEqualTo("Yes, water is allowed.");
        assertThat(String.join("\n", FakeLlm.INSTANCE.received)).doesNotContain("key=");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM rag_documents WHERE title = ?", Integer.class, doc.get("title"))).isEqualTo(1);
    }
}
