package com.skills.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** The seats table alone decides which seats exist and what they cost. */
class SeatPlanApiTest extends IntegrationTest {

    @AfterEach
    void removeTheExtraSeat() {
        jdbc.update("DELETE FROM seats WHERE seat_id = 'F12'");
    }

    private JsonNode seatMap() {
        Map<String, Object> b = booking("CARD", "F12");
        return anonymous().get("/api/v1/tickets/seats?movie=" + enc(movie) + "&date=" + b.get("showDate") + "&showtime=" + enc("7:30 PM")
                + "&format=" + enc("IMAX 70mm") + "&cinemaId=flagship-lincoln").body();
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }

    @Test
    void everySeatHasATierWithAPrice() {
        JsonNode map = seatMap();
        assertThat(map.get("seats")).hasSize(30);
        assertThat(map.get("totalSeats").asInt()).isEqualTo(30);
        for (JsonNode seat : map.get("seats")) {
            assertThat(map.at("/tierCatalog/" + seat.get("tier").asText() + "/price").asDouble()).as(seat.toString()).isPositive();
        }
    }

    @Test
    void aSeatAddedToTheDatabaseIsShownPricedAndSold() {
        assertThat(patron().pay("/api/v1/tickets/issue", booking("CARD", "F12")).status()).isEqualTo(400);
        jdbc.update("INSERT INTO seats (seat_id, row_label, seat_number, tier, view_rank) VALUES ('F12', 'F', 12, 'STANDARD', 99)");
        assertThat(seatMap().get("seats").findValuesAsText("id")).contains("F12").hasSize(31);
        JsonNode ticket = patron().pay("/api/v1/tickets/issue", booking("CARD", "F12")).body();
        assertThat(ticket.get("totalPaid").decimalValue()).isEqualByComparingTo("18.40"); // 16.00 x 1.15
    }

    @Test
    void tierPricesAreReadableWithoutAShowing() {
        JsonNode tiers = anonymous().get("/api/v1/tickets/seat-tiers").body();
        assertThat(tiers.findValuesAsText("id")).contains("VIP_RECLINER", "STANDARD");
        assertThat(tiers.get(0).get("basePrice").decimalValue()).isEqualByComparingTo("24.50");
        assertThat(tiers.get(0).get("seats")).hasSize(4);
    }
}
