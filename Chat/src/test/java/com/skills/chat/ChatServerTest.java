package com.skills.chat;

import com.skills.chat.model.ChatInMessage;
import com.skills.chat.model.ChatOutMessage;
import org.htmlunit.WebClient;
import org.htmlunit.html.HtmlPage;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.springframework.web.socket.sockjs.client.SockJsClient;
import org.springframework.web.socket.sockjs.client.WebSocketTransport;

import java.lang.reflect.Type;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

/** Uses the in-memory broker and a random port, so it needs no external service. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ChatServerTest {

    /**
     * Replaces the connection libraries in the page with a recorder that connects immediately.
     * A real SockJS connection would keep the page's only script thread busy, which delays its timers.
     */
    private static final String FAKE_STOMP = """
            var subscribed = {}, sent = [];
            SockJS = function () {};
            Stomp = { over: function () { return {
                connect: function (headers, ready) { ready('CONNECTED'); },
                subscribe: function (topic, callback) { subscribed[topic] = callback; },
                send: function (destination, headers, body) { sent.push(destination); },
                disconnect: function () {} }; } };
            connect();
            """;

    @LocalServerPort int port;
    private WebSocketStompClient stompClient;
    private StompSession session;
    private WebClient browser;

    @BeforeEach
    void connect() throws Exception {
        stompClient = new WebSocketStompClient(new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient()))));
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());
        session = stompClient.connectAsync("ws://localhost:" + port + "/ws", new StompSessionHandlerAdapter() {})
                .get(5, TimeUnit.SECONDS);
        browser = new WebClient();
    }

    @AfterEach
    void disconnect() {
        session.disconnect();
        stompClient.stop();
        browser.close();
    }

    @Test
    void broadcastsMessagesWithoutDelay() throws Exception {
        BlockingQueue<ChatOutMessage> received = subscribe("/chat/send");
        long start = System.nanoTime();
        for (int i = 0; i < 5; i++) session.send("/app/receive", new ChatInMessage("Hello Spring"));
        for (int i = 0; i < 5; i++) assertEquals("Hello Spring", received.poll(5, TimeUnit.SECONDS).getContent());
        long millis = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
        assertTrue(millis < 900, "handlers must not sleep, took " + millis + "ms");
    }

    @Test
    void typingAndJoinEventsReachTheTopicsThePageSubscribesTo() throws Exception {
        HtmlPage page = openPage();
        for (var route : List.of(List.of("/app/receive", "/chat/send"), List.of("/app/isTyping", "/chat/typing"),
                List.of("/app/newUserJoined", "/chat/newUser"))) {
            BlockingQueue<ChatOutMessage> received = subscribe(route.get(1));
            session.send(route.get(0), new ChatInMessage("x"));
            assertNotNull(received.poll(3, TimeUnit.SECONDS), "server must publish to " + route.get(1));
            assertEquals(true, page.executeJavaScript("'" + route.get(1) + "' in subscribed").getJavaScriptResult(),
                    "page must subscribe to " + route.get(1));
        }
    }

    @Test
    void messagesAndNamesAreShownAsTextNotHtml() throws Exception {
        HtmlPage page = openPage();
        String attack = "{body: JSON.stringify({content: '<b class=\"injected\">hi</b>'})}";
        page.executeJavaScript("subscribed['/chat/send'](" + attack + "); subscribed['/chat/newUser'](" + attack + ");");

        assertEquals(0, page.querySelectorAll(".injected").size());
        assertTrue(page.getElementById("chatMessages").getTextContent().contains("<b class"));
        assertTrue(page.getElementById("members").getTextContent().contains("just joined"));
    }

    @Test
    void typingNotificationsAreDebounced() throws Exception {
        HtmlPage page = openPage();
        page.executeJavaScript("for (var i = 0; i < 10; i++) { $('#message').trigger('keyup'); }");
        finishPageScripts();
        assertEquals(1, ((Number) page.executeJavaScript(
                "sent.filter(function (d) { return d === '/app/isTyping'; }).length").getJavaScriptResult()).intValue());
    }

    private HtmlPage openPage() throws Exception {
        HtmlPage page = browser.getPage("http://localhost:" + port + "/index.html");
        finishPageScripts(); // jQuery attaches the key handlers in the background
        page.executeJavaScript(FAKE_STOMP);
        return page;
    }

    /** Returns as soon as nothing is pending. The limit only matters when something hangs. */
    private void finishPageScripts() {
        assertEquals(0, browser.waitForBackgroundJavaScript(20_000), "the page's scripts did not finish");
    }

    private BlockingQueue<ChatOutMessage> subscribe(String topic) throws Exception {
        BlockingQueue<ChatOutMessage> queue = new LinkedBlockingQueue<>();
        session.subscribe(topic, new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return ChatOutMessage.class; }
            @Override public void handleFrame(StompHeaders headers, Object payload) { queue.add((ChatOutMessage) payload); }
        });
        Thread.sleep(200); // the simple broker does not acknowledge subscriptions
        return queue;
    }
}
