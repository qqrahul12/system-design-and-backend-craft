package com.skills.ai.ticket;

import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

/** Seat holds and sales. The table's primary key allows one owner per seat and showing. */
@Repository
@RequiredArgsConstructor
class SeatReservations {

    /** Takes a seat that is free, whose hold has expired, or that this user already holds. */
    private static final String CLAIM = """
            INSERT INTO seat_reservations AS r
                (movie_title, cinema_id, show_date, show_time, format, seat_id, user_id, lock_token, ticket_id, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (movie_title, cinema_id, show_date, show_time, format, seat_id) DO UPDATE
               SET user_id = EXCLUDED.user_id, lock_token = EXCLUDED.lock_token,
                   ticket_id = EXCLUDED.ticket_id, expires_at = EXCLUDED.expires_at
             WHERE r.ticket_id IS NULL AND (r.expires_at < now() OR r.user_id = EXCLUDED.user_id)
            """;

    private static final String SCREENING =
            " movie_title = ? AND cinema_id = ? AND show_date = ? AND show_time = ? AND format = ?";

    private final JdbcTemplate jdbc;

    void hold(Screening s, List<String> seats, String userId, String token, Instant expiresAt) {
        claim(s, seats, userId, token, null, Timestamp.from(expiresAt));
    }

    void sell(Screening s, List<String> seats, String userId, String ticketId) {
        claim(s, seats, userId, null, ticketId, null);
    }

    private void claim(Screening s, List<String> seats, String userId, String token, String ticketId, Timestamp expires) {
        for (String seat : seats) {
            int claimed = jdbc.update(CLAIM, s.movieTitle(), s.cinemaId(), s.showDate(), s.showTime(), s.format(),
                    seat, userId, token, ticketId, expires);
            if (claimed == 0) throw ApiException.conflict("Seat " + seat + " has just been taken. Please choose another.");
        }
    }

    List<String> releaseHold(String token, String userId) {
        return jdbc.queryForList("DELETE FROM seat_reservations WHERE lock_token = ? AND user_id = ? AND ticket_id IS NULL "
                + "RETURNING seat_id", String.class, token, userId);
    }

    int releaseAllHolds() {
        return jdbc.update("DELETE FROM seat_reservations WHERE ticket_id IS NULL");
    }

    void releaseTicket(String ticketId) {
        jdbc.update("DELETE FROM seat_reservations WHERE ticket_id = ?", ticketId);
    }

    List<String> sold(Screening s) {
        return find(s, "ticket_id IS NOT NULL");
    }

    List<String> held(Screening s) {
        return find(s, "ticket_id IS NULL AND expires_at > now()");
    }

    private List<String> find(Screening s, String state) {
        return jdbc.queryForList("SELECT seat_id FROM seat_reservations WHERE" + SCREENING + " AND " + state + " ORDER BY seat_id",
                String.class, s.movieTitle(), s.cinemaId(), s.showDate(), s.showTime(), s.format());
    }
}
