package com.skills.ai.persistence.queries;

/** SQL for saved conversations. */
public final class SessionSqlQueries {

    private SessionSqlQueries() {}

    private static final String SELECT =
            "SELECT session_id, title, session_type, last_active_at, created_at, message_count, summary_text, messages_json " +
            "FROM chat_sessions ";

    public static final String SELECT_SESSIONS_OF_USER = SELECT + "WHERE user_id = ? ORDER BY last_active_at DESC LIMIT 100";

    public static final String SELECT_SESSION = SELECT + "WHERE session_id = ? AND user_id = ?";

    /** Writes nothing when the session belongs to another user. */
    public static final String UPSERT_SESSION = """
            INSERT INTO chat_sessions (
                session_id, user_id, title, session_type, last_active_at, created_at, message_count, summary_text, messages_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (session_id) DO UPDATE SET
                title = EXCLUDED.title,
                session_type = EXCLUDED.session_type,
                last_active_at = EXCLUDED.last_active_at,
                message_count = EXCLUDED.message_count,
                summary_text = EXCLUDED.summary_text,
                messages_json = EXCLUDED.messages_json
            WHERE chat_sessions.user_id = EXCLUDED.user_id
            """;

    public static final String DELETE_SESSION = "DELETE FROM chat_sessions WHERE session_id = ? AND user_id = ?";
}
