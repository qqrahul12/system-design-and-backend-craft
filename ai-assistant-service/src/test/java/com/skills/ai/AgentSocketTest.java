package com.skills.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AgentSocketTest extends IntegrationTest {

    private final BlockingQueue<JsonNode> messages = new LinkedBlockingQueue<>();

    private WebSocket connect(Client c, String origin) {
        var builder = HttpClient.newHttpClient().newWebSocketBuilder().header("Origin", origin);
        if (c.cookie() != null) builder.header("Cookie", c.cookie());
        return builder.buildAsync(URI.create("ws://localhost:" + port + "/ws/agents"), new WebSocket.Listener() {
            private final StringBuilder text = new StringBuilder();

            @Override
            public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {
                text.append(data);
                if (last) {
                    try {
                        messages.add(json.readTree(text.toString()));
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                    text.setLength(0);
                }
                socket.request(1);
                return null;
            }
        }).join();
    }

    private JsonNode next(String... types) throws Exception {
        for (JsonNode m; (m = messages.poll(10, TimeUnit.SECONDS)) != null; ) {
            for (String type : types) if (type.equals(m.path("type").asText())) return m;
        }
        throw new AssertionError("no message of the expected type");
    }

    private void start(WebSocket socket) {
        socket.sendText("{\"action\":\"START\",\"role\":\"EXECUTIVE_ADMIN\",\"objective\":\"Book 1 seat for " + movie + " tomorrow by card\"}", true).join();
    }

    private int tickets(Client c) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM tickets WHERE user_id = ?", Integer.class, c.userId);
    }

    @Test
    void aRunBuysForTheSignedInUser() throws Exception {
        Client c = signedIn("VIP_PATRON", "BOOK_SEATS", "AGENT_ORCHESTRATE");
        start(connect(c, "http://localhost:3000"));
        assertThat(next("AGENT_STEP").at("/step/agentId").asText()).isEqualTo("supervisor");
        assertThat(next("FINAL_SYNTHESIS", "ERROR").path("ticketId").asText()).startsWith("TKT-");
        assertThat(tickets(c)).isEqualTo(1);
    }

    @Test
    void aCustomerWithoutThePermissionIsRefused() throws Exception {
        Client c = patron();
        start(connect(c, "http://localhost:3000"));
        assertThat(next("FINAL_SYNTHESIS", "ERROR").path("type").asText()).isEqualTo("ERROR");
        assertThat(tickets(c)).isZero();
    }

    @Test
    void otherWebsitesAndStrangersCannotConnect() {
        Client c = signedIn("VIP_PATRON", "BOOK_SEATS", "AGENT_ORCHESTRATE");
        assertThatThrownBy(() -> connect(c, "https://other-site.example")).hasMessageContaining("WebSocketHandshake");
        assertThatThrownBy(() -> connect(anonymous(), "http://localhost:3000")).hasMessageContaining("WebSocketHandshake");
    }
}
