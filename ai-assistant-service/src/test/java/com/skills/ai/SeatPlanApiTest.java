package com.skills.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** The database alone decides which seats an auditorium has and what they cost. */
class SeatPlanApiTest extends IntegrationTest {

    private static final String ISSUE = "/api/v1/tickets/issue";

    @AfterEach
    void restore() {
        jdbc.update("DELETE FROM seats WHERE seat_id = 'F12'");
        jdbc.update("UPDATE screening_formats SET price_multiplier = 1 WHERE format LIKE 'ScreenX%'");
    }

    private Map<String, Object> at(String cinema, String format, String... seats) {
        Map<String, Object> b = booking("CARD", seats);
        b.put("cinemaId", cinema);
        b.put("format", format);
        return b;
    }

    private JsonNode seatMap(String format) {
        return anonymous().get("/api/v1/tickets/seats?movie=" + enc(movie) + "&date=" + booking("CARD", "A1").get("showDate")
                + "&showtime=" + enc("7:30 PM") + "&format=" + enc(format) + "&cinemaId=flagship-lincoln").body();
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    private double total(Map<String, Object> booking) {
        return anonymous().post("/api/v1/tickets/quote", booking).body().get("total").asDouble();
    }

    @Test
    void everySeatHasATierWithAPrice() {
        JsonNode map = seatMap("IMAX 70mm");
        assertThat(map.get("seats")).hasSize(30);
        assertThat(map.get("totalSeats").asInt()).isEqualTo(30);
        for (JsonNode seat : map.get("seats")) {
            assertThat(map.at("/tierCatalog/" + seat.get("tier").asText() + "/price").asDouble()).as(seat.toString()).isPositive();
        }
    }

    @Test
    void anAuditoriumHasItsOwnSeats() {
        assertThat(patron().pay(ISSUE, booking("CARD", "F12")).status()).isEqualTo(400);
        jdbc.update("INSERT INTO seats (auditorium_id, seat_id, row_label, seat_number, tier, view_rank) "
                + "VALUES ('aud-01', 'F12', 'F', 12, 'STANDARD', 99)");
        assertThat(seatMap("IMAX 70mm").get("seats").findValuesAsText("id")).contains("F12").hasSize(31);
        assertThat(seatMap("ScreenX 270°").get("seats").findValuesAsText("id")).doesNotContain("F12").hasSize(30);
        assertThat(patron().pay(ISSUE, at("flagship-lincoln", "ScreenX 270°", "F12")).status()).isEqualTo(400);
        JsonNode ticket = patron().pay(ISSUE, booking("CARD", "F12")).body();
        assertThat(ticket.get("totalPaid").decimalValue()).isEqualByComparingTo("18.40"); // 16.00 x 1.15

        JsonNode rooms = anonymous().get("/api/v1/movies/auditoriums").body();
        assertThat(rooms.get(0).get("capacity").asInt()).isEqualTo(31);
        assertThat(rooms.get(4).get("capacity").asInt()).isEqualTo(30);
    }

    @Test
    void formatSurchargesComeFromTheDatabase() {
        assertThat(total(at("west-end-pavilion", "Dolby Cinema", "A2"))).isEqualTo(16.80);
        assertThat(total(at("west-end-pavilion", "Standard 70mm", "A2"))).isEqualTo(16.00);
        assertThat(total(at("flagship-lincoln", "ScreenX 270°", "A2"))).isEqualTo(16.00);
        jdbc.update("UPDATE screening_formats SET price_multiplier = 1.5 WHERE format LIKE 'ScreenX%'");
        assertThat(total(at("flagship-lincoln", "ScreenX 270°", "A2"))).isEqualTo(24.00);
    }

    @Test
    void aCinemaSellsOnlyTheFormatsOfItsAuditoriums() {
        assertThat(patron().pay(ISSUE, at("flagship-lincoln", "Dolby Cinema", "A2")).status()).isEqualTo(400);
        assertThat(patron().pay(ISSUE, at("flagship-lincoln", "Standard 4K Laser", "A2")).status()).isEqualTo(400);
    }

    @Test
    void theSeatPlanIsReadableWithoutAShowing() {
        JsonNode plan = anonymous().get("/api/v1/tickets/seat-plan?auditoriumId=aud-03").body();
        assertThat(plan.get("seats")).hasSize(30);
        assertThat(plan.at("/tiers/0/id").asText()).isEqualTo("VIP_RECLINER");
        assertThat(plan.at("/tiers/0/basePrice").decimalValue()).isEqualByComparingTo("24.50");
    }
}
