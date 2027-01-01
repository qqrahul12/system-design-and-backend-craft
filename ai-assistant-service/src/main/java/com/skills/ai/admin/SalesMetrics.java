package com.skills.ai.admin;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Every business figure on the dashboards, measured from sales. What cannot be measured is null. */
@Component
@RequiredArgsConstructor
public class SalesMetrics {

    private static final String SEATS = "COALESCE(cardinality(string_to_array(NULLIF(seats_csv, ''), ',')), 0)";
    private static final String SOLD = "FROM tickets WHERE status <> 'CANCELLED' ";

    /** @param occupancyPct average share of seats sold, over showings with at least one sale */
    public record Totals(BigDecimal ticketRevenue, int seatsSold, BigDecimal foodRevenue, int foodOrders, double occupancyPct) {
        public BigDecimal revenue() {
            return ticketRevenue.add(foodRevenue);
        }

        public Double averageSeatPrice() {
            return seatsSold == 0 ? null : round(ticketRevenue.doubleValue() / seatsSold, 2);
        }

        public Double foodOrdersPer100Seats() {
            return seatsSold == 0 ? null : round(foodOrders * 100.0 / seatsSold, 1);
        }
    }

    private final JdbcTemplate jdbc;

    public Totals totals() {
        return new Totals(
                jdbc.queryForObject("SELECT COALESCE(SUM(total_paid), 0) " + SOLD, BigDecimal.class),
                jdbc.queryForObject("SELECT COALESCE(SUM(" + SEATS + "), 0) " + SOLD, Integer.class),
                jdbc.queryForObject("SELECT COALESCE(SUM(total_amount), 0) FROM concession_orders", BigDecimal.class),
                jdbc.queryForObject("SELECT COUNT(*) FROM concession_orders", Integer.class),
                round(jdbc.queryForObject("SELECT COALESCE(AVG(sold), 0) * 100.0 / 30 FROM (SELECT COUNT(*) AS sold FROM seat_reservations "
                        + "WHERE ticket_id IS NOT NULL GROUP BY movie_title, cinema_id, show_date, show_time, format) s", Double.class), 1));
    }

    /** Last 7 days against the 7 before, in percent. Null when the earlier week had no sales. */
    public Double revenueChangePct() {
        return change(revenueBetween(7, 0), revenueBetween(14, 7));
    }

    public Double seatsChangePct() {
        return change(seatsBetween(7, 0), seatsBetween(14, 7));
    }

    private double revenueBetween(int from, int to) {
        return jdbc.queryForObject("SELECT (SELECT COALESCE(SUM(total_paid), 0) " + SOLD + "AND " + window("issued_at") + ") + "
                + "(SELECT COALESCE(SUM(total_amount), 0) FROM concession_orders WHERE " + window("created_at") + ")", Double.class, from, to, from, to);
    }

    private double seatsBetween(int from, int to) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(" + SEATS + "), 0) " + SOLD + "AND " + window("issued_at"), Double.class, from, to);
    }

    private static String window(String column) {
        return column + " >= now() - ? * interval '1 day' AND " + column + " < now() - ? * interval '1 day'";
    }

    private static Double change(double now, double before) {
        return before == 0 ? null : round((now - before) * 100 / before, 1);
    }

    /** The last 7 days, oldest first. */
    public List<Map<String, Object>> daily() {
        return jdbc.query("SELECT d::date AS day, "
                        + "(SELECT COALESCE(SUM(total_paid), 0) " + SOLD + "AND issued_at::date = d::date) AS revenue, "
                        + "(SELECT COALESCE(SUM(" + SEATS + "), 0) " + SOLD + "AND issued_at::date = d::date) AS seats, "
                        + "(SELECT COALESCE(SUM(total_amount), 0) FROM concession_orders WHERE created_at::date = d::date) AS food "
                        + "FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, interval '1 day') d ORDER BY d",
                (rs, i) -> Map.of("day", label(rs.getObject("day", LocalDate.class)), "revenue", rs.getBigDecimal("revenue"),
                        "tickets", rs.getInt("seats"), "concessions", rs.getBigDecimal("food")));
    }

    /** Share of seats sold per genre, with the guest rating of its films on a 10-point scale. */
    public List<Map<String, Object>> genres() {
        return jdbc.query("WITH sold AS (SELECT m.genre, SUM(" + SEATS + ") AS seats, AVG(NULLIF(m.rating, 0)) AS rating "
                        + "FROM tickets t JOIN movies m ON m.title = t.movie_title WHERE t.status <> 'CANCELLED' AND m.genre IS NOT NULL GROUP BY m.genre) "
                        + "SELECT genre, rating, ROUND(100.0 * seats / NULLIF(SUM(seats) OVER (), 0)) AS share FROM sold ORDER BY seats DESC",
                (rs, i) -> {
                    Map<String, Object> genre = new LinkedHashMap<>();
                    genre.put("genre", rs.getString("genre"));
                    genre.put("share", rs.getInt("share"));
                    genre.put("growth", null); // not enough history is kept to measure it
                    genre.put("sentiment", round(rs.getDouble("rating") * 2, 1));
                    return genre;
                });
    }

    public List<String> bestSellers(int limit) {
        return jdbc.queryForList("SELECT movie_title " + SOLD + "GROUP BY movie_title ORDER BY SUM(" + SEATS + ") DESC LIMIT ?", String.class, limit);
    }

    private static String label(LocalDate day) {
        String name = day.getDayOfWeek().name();
        return name.charAt(0) + name.substring(1, 3).toLowerCase();
    }

    static double round(double value, int digits) {
        double scale = Math.pow(10, digits);
        return Math.round(value * scale) / scale;
    }
}
