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
    /** Formats the booking page offers at every cinema, besides those in the auditoriums table. */
    private static final List<String> COMMON_FORMATS = List.of("IMAX 70mm", "Dolby Cinema", "Standard 4K Laser");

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
        List<Map<String, Object>> rooms = jdbc.queryForList(
                "SELECT name, format, cinema_id FROM auditoriums WHERE LOWER(format) = LOWER(?) ORDER BY id", format.trim());
        String canonicalFormat = rooms.isEmpty()
                ? COMMON_FORMATS.stream().filter(f -> f.equalsIgnoreCase(format.trim())).findFirst()
                        .orElseThrow(() -> ApiException.badRequest("Unknown format."))
                : (String) rooms.get(0).get("format");
        String auditorium = rooms.stream().filter(r -> cinemaId.equals(r.get("cinema_id")))
                .map(r -> (String) r.get("name")).findFirst().orElse(canonicalFormat + " screen");
        return new Screening((String) movies.get(0).get("title"), date, canonicalTime, canonicalFormat, cinemaId, auditorium);
    }

    public void requireOnSale(Screening screening) {
        ZonedDateTime now = ZonedDateTime.now(zone);
        if (!startsAt(screening.showDate(), screening.showTime()).isAfter(now)) {
            throw ApiException.badRequest("This showing has already started.");
        }
        if (screening.showDate().isAfter(now.toLocalDate().plusDays(MAX_DAYS_AHEAD))) {
            throw ApiException.badRequest("Tickets are not on sale for this date yet.");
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
