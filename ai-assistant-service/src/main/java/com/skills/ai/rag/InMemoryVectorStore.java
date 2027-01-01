package com.skills.ai.rag;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.util.AfterCommit;
import com.skills.ai.util.JsonUtils;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Searches vectors in memory and keeps them in PostgreSQL, so they survive a restart.
 * Other running servers see new documents only after they restart.
 */
@Component
@RequiredArgsConstructor
public class InMemoryVectorStore {

    private final JdbcTemplate jdbc;
    private final Map<String, VectorDocument> index = new ConcurrentHashMap<>();

    @PostConstruct
    void load() {
        jdbc.query("SELECT * FROM rag_documents", rs -> {
            VectorDocument doc = VectorDocument.builder().id(rs.getString("id")).title(rs.getString("title"))
                    .content(rs.getString("content")).embeddingModel(rs.getString("embedding_model"))
                    .embedding(JsonUtils.fromJson(rs.getString("embedding_json"), new TypeReference<List<Double>>() {}))
                    .metadata(Map.of("chunkIndex", rs.getInt("chunk_index"), "totalChunks", rs.getInt("total_chunks")))
                    .build();
            index.put(doc.getId(), doc);
        });
    }

    /** Replaces everything stored under this title. */
    @Transactional
    public void replace(String title, List<VectorDocument> chunks) {
        jdbc.update("DELETE FROM rag_documents WHERE title = ?", title);
        for (VectorDocument d : chunks) {
            jdbc.update("INSERT INTO rag_documents (id, title, content, chunk_index, total_chunks, embedding_model, embedding_json) "
                            + "VALUES (?, ?, ?, ?, ?, ?, ?)", d.getId(), title, d.getContent(), d.getMetadata().get("chunkIndex"),
                    d.getMetadata().get("totalChunks"), d.getEmbeddingModel(), JsonUtils.toJson(d.getEmbedding()));
        }
        AfterCommit.run(() -> {
            index.values().removeIf(d -> title.equals(d.getTitle()));
            chunks.forEach(d -> index.put(d.getId(), d));
        });
    }

    public List<VectorDocument> similaritySearch(String model, List<Double> query, int limit) {
        return index.values().stream().filter(d -> model.equals(d.getEmbeddingModel()))
                .map(d -> VectorDocument.builder().id(d.getId()).title(d.getTitle()).content(d.getContent())
                        .metadata(d.getMetadata()).similarityScore(cosineSimilarity(query, d.getEmbedding())).build())
                .filter(d -> d.getSimilarityScore() > 0)
                .sorted(Comparator.comparingDouble(VectorDocument::getSimilarityScore).reversed()).limit(limit).toList();
    }

    public int size() {
        return index.size();
    }

    static double cosineSimilarity(List<Double> a, List<Double> b) {
        if (a.size() != b.size()) return 0;
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.size(); i++) {
            dot += a.get(i) * b.get(i);
            normA += a.get(i) * a.get(i);
            normB += b.get(i) * b.get(i);
        }
        return normA == 0 || normB == 0 ? 0 : dot / Math.sqrt(normA * normB);
    }
}
