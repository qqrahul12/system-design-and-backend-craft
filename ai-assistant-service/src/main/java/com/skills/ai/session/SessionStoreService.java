package com.skills.ai.session;

import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static com.skills.ai.persistence.queries.SessionSqlQueries.*;

/** Saved conversations. Every query includes the owner, so one user can never reach another's. */
@Service
@RequiredArgsConstructor
public class SessionStoreService {

    private final JdbcTemplate jdbc;

    public List<SessionSummary> listSessions(String userId) {
        return jdbc.query(SELECT_SESSIONS_OF_USER, SessionStoreService::map, userId);
    }

    public Optional<SessionSummary> getSession(String userId, String id) {
        return jdbc.query(SELECT_SESSION, SessionStoreService::map, id, userId).stream().findFirst();
    }

    public SessionSummary saveSession(String userId, SessionSummary s) {
        if (s.sessionId() == null || s.sessionId().isBlank() || s.sessionId().length() > 64) {
            throw ApiException.badRequest("sessionId is required, up to 64 characters.");
        }
        Instant now = Instant.now();
        SessionSummary saved = new SessionSummary(s.sessionId(),
                s.title() == null || s.title().isBlank() ? "Untitled" : s.title().substring(0, Math.min(255, s.title().length())),
                s.type() == null ? "CHAT" : s.type(), s.createdAt() == null ? now : s.createdAt(),
                s.lastActiveAt() == null ? now : s.lastActiveAt(), s.interactionCount(), s.lastPreview(),
                s.events() == null ? List.of() : s.events());
        int written = jdbc.update(UPSERT_SESSION, saved.sessionId(), userId, saved.title(), saved.type(),
                Timestamp.from(saved.lastActiveAt()), Timestamp.from(saved.createdAt()), saved.interactionCount(),
                saved.lastPreview(), JsonUtils.toJson(saved.events()));
        if (written == 0) throw ApiException.notFound("Session not found."); // the id belongs to someone else
        return saved;
    }

    public boolean deleteSession(String userId, String id) {
        return jdbc.update(DELETE_SESSION, id, userId) > 0;
    }

    private static SessionSummary map(ResultSet rs, int row) throws SQLException {
        return new SessionSummary(rs.getString("session_id"), rs.getString("title"), rs.getString("session_type"),
                rs.getTimestamp("created_at").toInstant(), rs.getTimestamp("last_active_at").toInstant(),
                rs.getInt("message_count"), rs.getString("summary_text"),
                JsonUtils.fromJsonListOfMaps(rs.getString("messages_json")));
    }
}
