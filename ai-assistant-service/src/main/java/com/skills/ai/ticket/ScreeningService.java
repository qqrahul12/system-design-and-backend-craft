package com.skills.ai.ticket;

import com.skills.ai.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/** Checks a requested showing against the catalog and returns its canonical form. */
@Service
public class ScreeningService {

    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.US);
    private static final int MAX_DAYS_AHEAD = 90;

    private final JdbcTemplate jdbc;
    private final ZoneId zone;

    public ScreeningService(JdbcTemplate jdbc, @Value("${cinemind.timezone:}") String zone) {
        this.jdbc = jdbc;
        this.zone = zone.isBlank() ? ZoneId.systemDefault() : ZoneId.of(zone);
    }

    public Screening resolve(String title, LocalDate date, String time, String format, String cinemaId) {
        if (blank(title) || date == null || blank(time) || blank(format) || blank(cinemaId)) {
            throw ApiException.badRequest("movieTitle, showDate, showTime, format and cinemaId are required.");
        }
        List<Map<String, Object>> movies = jdbc.queryForList(
                "SELECT title, showtimes FROM movies WHERE LOWER(title) = LOWER(?) ORDER BY id LIMIT 1", title.trim());
        if (movies.isEmpty()) throw ApiException.notFound("This film is not showing.");
        String canonicalTime = canonicalTime(time);
        String showtimes = Objects.toString(movies.get(0).get("showtimes"), "");
        boolean scheduled = Arrays.stream(showtimes.split(",")).filter(s -> !s.isBlank())
                .anyMatch(s -> canonicalTime.equals(canonicalTime(s)));
        if (!scheduled) throw ApiException.badRequest("There is no " + canonicalTime + " showing of this film.");

        if (jdbc.queryForObject("SELECT COUNT(*) FROM cinemas WHERE id = ?", Integer.class, cinemaId) == 0) {
            throw ApiException.notFound("Unknown cinema.");
        }
        // A showing is sold per cinema and format, so the first auditorium with that format plays it.
        List<Map<String, Object>> rooms = jdbc.queryForList("SELECT id, name, format FROM auditoriums "
                + "WHERE cinema_id = ? AND LOWER(format) = LOWER(?) ORDER BY id LIMIT 1", cinemaId, format.trim());
        if (rooms.isEmpty()) throw ApiException.badRequest("This cinema has no auditorium for " + format.trim() + ".");
        Map<String, Object> room = rooms.get(0);
        return new Screening((String) movies.get(0).get("title"), date, canonicalTime, (String) room.get("format"), cinemaId,
                (String) room.get("id"), (String) room.get("name"));
    }

    public void requireOnSale(Screening screening) {
        ZonedDateTime now = ZonedDateTime.now(zone);
        if (!startsAt(screening.showDate(), screening.showTime()).isAfter(now)) {
            throw ApiException.badRequest("This showing has already started.");
        }
        if (screening.showDate().isAfter(now.toLocalDate().plusDays(MAX_DAYS_AHEAD))) {
            throw ApiException.badRequest("Tickets are not on sale for this date yet.");
        }
        LocalDate opens = releaseDate(screening.movieTitle());
        if (opens != null && screening.showDate().isBefore(opens)) {
            throw ApiException.badRequest("This film opens on " + opens + ".");
        }
    }

    /** Null when the film has no complete release date. */
    private LocalDate releaseDate(String title) {
        List<String> dates = jdbc.queryForList("SELECT release_date FROM movies WHERE title = ? ORDER BY id LIMIT 1", String.class, title);
        try {
            return dates.isEmpty() || blank(dates.get(0)) ? null : LocalDate.parse(dates.get(0).trim());
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    public boolean startsWithin(LocalDate date, String time, int hours) {
        return startsAt(date, time).isBefore(ZonedDateTime.now(zone).plusHours(hours));
    }

    public LocalDate today() {
        return LocalDate.now(zone);
    }

    private ZonedDateTime startsAt(LocalDate date, String time) {
        return date.atTime(LocalTime.parse(time, TIME)).atZone(zone);
    }

    private static String canonicalTime(String time) {
        try {
            return LocalTime.parse(time.trim().toUpperCase(Locale.ROOT).replaceAll("\\s+", " "), TIME).format(TIME);
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("Showtimes look like 7:30 PM.");
        }
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }
}
