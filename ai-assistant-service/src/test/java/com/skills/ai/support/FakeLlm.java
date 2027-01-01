package com.skills.ai.support;

import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;

/** Stands in for the chat and embedding providers on this machine. Refuses every call until told to answer. */
public final class FakeLlm {

    public static final FakeLlm INSTANCE = new FakeLlm();

    /** Request lines and bodies, in order. */
    public final List<String> received = new CopyOnWriteArrayList<>();
    private volatile String answer;
    private final HttpServer server;

    private FakeLlm() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            received.add(exchange.getRequestURI() + "\n" + body);
            boolean embedding = exchange.getRequestURI().getPath().contains("embed");
            String reply = answer == null ? "{\"error\":{\"message\":\"refused\"}}"
                    : embedding ? "{\"embedding\":{\"values\":[1.0,0.5,0.25]}}"
                    : "{\"id\":\"1\",\"object\":\"chat.completion\",\"created\":1,\"model\":\"m\",\"choices\":[{\"index\":0,"
                    + "\"finish_reason\":\"stop\",\"message\":{\"role\":\"assistant\",\"content\":\"" + answer + "\"}}]}";
            byte[] bytes = reply.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(answer == null ? 401 : 200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    public void answerWith(String text) {
        answer = text;
    }

    public void refuse() {
        answer = null;
        received.clear();
    }
}
