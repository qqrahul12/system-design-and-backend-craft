package com.skills.ai.rag;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.web.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Turns text into vectors with Gemini, or with a simple local word hash when no key is configured.
 * The two are never mixed: vectors from different models cannot be compared.
 */
@Slf4j
@Service
public class GeminiEmbeddingService {

    private static final int LOCAL_DIMENSIONS = 768;

    private final String apiKey;
    private final String url;
    private final boolean remote;
    private final RestClient client;

    public GeminiEmbeddingService(@Value("${ai.gemini.api-key}") String apiKey, @Value("${ai.gemini.embedding-url}") String url) {
        this.apiKey = apiKey;
        this.url = url;
        this.remote = !apiKey.isBlank() && !apiKey.startsWith("your-");
        SimpleClientHttpRequestFactory timeouts = new SimpleClientHttpRequestFactory();
        timeouts.setConnectTimeout(3_000);
        timeouts.setReadTimeout(10_000);
        this.client = RestClient.builder().requestFactory(timeouts).build();
        if (!remote) log.info("No Gemini key: the knowledge base uses local word matching.");
    }

    /** Stored with each vector, so a search only compares vectors of the same kind. */
    public String model() {
        return remote ? "gemini-embedding-001" : "local-word-hash";
    }

    public List<Double> embed(String text) {
        if (!remote) return localVector(text);
        try {
            JsonNode reply = client.post().uri(url)
                    .header("x-goog-api-key", apiKey) // a key in the URL would end up in logs
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("content", Map.of("parts", List.of(Map.of("text", text)))))
                    .retrieve().body(JsonNode.class);
            List<Double> vector = new ArrayList<>();
            if (reply != null) reply.path("embedding").path("values").forEach(v -> vector.add(v.asDouble()));
            if (vector.isEmpty()) throw new IllegalStateException("empty embedding");
            return vector;
        } catch (Exception e) {
            log.warn("Embedding request failed: {}", e.getMessage());
            throw ApiException.unavailable("The knowledge base is unavailable right now. Please try again later.");
        }
    }

    private static List<Double> localVector(String text) {
        double[] values = new double[LOCAL_DIMENSIONS];
        for (String word : text.toLowerCase().split("\\W+")) {
            if (!word.isBlank()) values[Math.floorMod(word.hashCode(), LOCAL_DIMENSIONS)] += 1;
        }
        List<Double> vector = new ArrayList<>(LOCAL_DIMENSIONS);
        for (double v : values) vector.add(v);
        return vector;
    }
}
