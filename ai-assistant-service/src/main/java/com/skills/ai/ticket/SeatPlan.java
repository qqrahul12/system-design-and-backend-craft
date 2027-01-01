package com.skills.ai.ticket;

import com.skills.ai.patterns.strategy.PricingEngine;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Which seats exist and what they cost. The seats and seat_tiers tables are the only source. */
@Component
@RequiredArgsConstructor
public class SeatPlan {

    /** A lower viewRank is a better view. */
    public record Seat(String id, String row, int number, String tier, int viewRank) {}
    public record Tier(String id, String name, String shortName, String description, BigDecimal basePrice, List<String> seats) {}
    public record Line(String tier, String name, int count, BigDecimal unitPrice, BigDecimal subtotal) {}

    private final JdbcTemplate jdbc;
    private final PricingEngine pricing;

    public List<Seat> seats() {
        return jdbc.query("SELECT seat_id, row_label, seat_number, tier, view_rank FROM seats ORDER BY row_label, seat_number",
                (rs, i) -> new Seat(rs.getString("seat_id"), rs.getString("row_label"), rs.getInt("seat_number"),
                        rs.getString("tier"), rs.getInt("view_rank")));
    }

    public List<Tier> tiers() {
        Map<String, List<String>> seats = seats().stream()
                .collect(Collectors.groupingBy(Seat::tier, Collectors.mapping(Seat::id, Collectors.toList())));
        return jdbc.query("SELECT tier, name, short_name, description, base_price FROM seat_tiers ORDER BY base_price DESC, tier",
                (rs, i) -> new Tier(rs.getString("tier"), rs.getString("name"), rs.getString("short_name"), rs.getString("description"),
                        rs.getBigDecimal("base_price"), seats.getOrDefault(rs.getString("tier"), List.of())));
    }

    /** Returns the seats in a fixed order, which also keeps concurrent bookings from deadlocking. */
    public List<String> validate(List<String> requested) {
        if (requested == null || requested.isEmpty()) throw ApiException.badRequest("Choose at least one seat.");
        List<String> chosen = requested.stream().map(s -> s == null ? "" : s.trim().toUpperCase(Locale.ROOT)).sorted().toList();
        if (new HashSet<>(chosen).size() != chosen.size()) throw ApiException.badRequest("A seat is listed twice.");
        Set<String> existing = ids();
        for (String seat : chosen) {
            if (!existing.contains(seat)) throw ApiException.badRequest("There is no seat " + seat + ".");
        }
        return chosen;
    }

    public Set<String> ids() {
        return seats().stream().map(Seat::id).collect(Collectors.toSet());
    }

    /** The free seats next to each other in one row with the best view. Empty when there are none. */
    public List<String> bestTogether(Collection<String> free, int count) {
        List<Seat> all = seats();
        List<String> best = List.of();
        int bestRank = Integer.MAX_VALUE;
        for (int from = 0; from + count <= all.size(); from++) {
            List<Seat> block = all.subList(from, from + count);
            Seat first = block.get(0);
            Seat last = block.get(count - 1);
            boolean together = first.row().equals(last.row()) && last.number() - first.number() == count - 1;
            int rank = block.stream().mapToInt(Seat::viewRank).sum();
            if (together && rank < bestRank && block.stream().allMatch(s -> free.contains(s.id()))) {
                best = block.stream().map(Seat::id).toList();
                bestRank = rank;
            }
        }
        return best;
    }

    public List<Line> price(List<String> seats, String format) {
        List<Line> lines = new ArrayList<>();
        int priced = 0;
        for (Tier tier : tiers()) {
            int count = (int) seats.stream().filter(tier.seats()::contains).count();
            if (count == 0) continue;
            BigDecimal unit = pricing.seatPrice(tier.basePrice(), format);
            lines.add(new Line(tier.id(), tier.name(), count, unit, unit.multiply(BigDecimal.valueOf(count))));
            priced += count;
        }
        if (priced != seats.size()) throw ApiException.badRequest("One of these seats no longer exists.");
        return lines;
    }
}
