package com.skills.ai;

import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

class CheckoutApiTest extends IntegrationTest {

    private static final String ISSUE = "/api/v1/tickets/issue";

    @Test
    void ticketsAreSoldFromTheReleaseDate() {
        Client c = patron();
        jdbc.update("UPDATE movies SET release_date = ? WHERE title = ?", java.time.LocalDate.now().plusDays(3).toString(), movie);
        assertThat(c.pay(ISSUE, booking("CARD", "A2")).status()).isEqualTo(400); // the day before

        jdbc.update("UPDATE movies SET release_date = ? WHERE title = ?", java.time.LocalDate.now().plusDays(2).toString(), movie);
        assertThat(c.pay(ISSUE, booking("CARD", "A2")).status()).isEqualTo(200);
    }

    @Test
    void serverSetsThePriceAndChargesTheWallet() {
        Client c = patron();
        fund(c, "100.00");
        Map<String, Object> b = booking("WALLET", "C3", "A2"); // (24.50 + 16.00) x 1.15
        b.put("totalPaid", 0.01);

        Reply r = c.pay(ISSUE, b);

        assertThat(r.status()).isEqualTo(200);
        assertThat(r.body().get("totalPaid").decimalValue()).isEqualByComparingTo("46.58");
        assertThat(balance(c)).isEqualByComparingTo("53.42");
    }

    @Test
    void quoteMatchesWhatIsCharged() {
        Reply q = anonymous().post("/api/v1/tickets/quote", booking("CARD", "C3", "A2"));
        assertThat(q.status()).isEqualTo(200);
        assertThat(q.body().get("total").decimalValue()).isEqualByComparingTo("46.58");
    }

    @Test
    void paymentMethodAndIdempotencyKeyAreRequired() {
        Client c = patron();
        Map<String, Object> noMethod = booking("CARD", "A2");
        noMethod.remove("paymentMethod");
        assertThat(c.pay(ISSUE, noMethod).status()).isEqualTo(400);
        assertThat(c.pay(ISSUE, booking("FREE", "A2")).status()).isEqualTo(400);
        assertThat(c.post(ISSUE, booking("CARD", "A2")).status()).isEqualTo(400);
        assertThat(seatsTaken()).isZero();
    }

    @Test
    void insufficientFundsReleaseTheSeats() {
        Client poor = patron();
        assertThat(poor.pay(ISSUE, booking("WALLET", "A2")).status()).isEqualTo(402);
        assertThat(seatsTaken()).isZero();
        assertThat(patron().pay(ISSUE, booking("CARD", "A2")).status()).isEqualTo(200);
    }

    @Test
    void retryWithTheSameKeyChargesOnce() {
        Client c = patron();
        fund(c, "100.00");
        Reply first = c.pay(ISSUE, booking("WALLET", "A2"), "same-key");
        Reply again = c.pay(ISSUE, booking("WALLET", "A2"), "same-key");
        assertThat(again.status()).isEqualTo(200);
        assertThat(again.body().get("ticketId")).isEqualTo(first.body().get("ticketId"));
        assertThat(balance(c)).isEqualByComparingTo("81.60");
    }

    @Test
    void oneSeatIsSoldOnceUnderConcurrency() throws Exception {
        List<Client> buyers = List.of(patron(), patron(), patron(), patron(), patron(), patron());
        try (var pool = Executors.newFixedThreadPool(6)) {
            List<Callable<Integer>> calls = buyers.stream()
                    .map(b -> (Callable<Integer>) () -> b.pay(ISSUE, booking("CARD", "D3")).status()).toList();
            List<Integer> codes = pool.invokeAll(calls).stream().map(f -> {
                try {
                    return f.get();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }).sorted().toList();
            assertThat(codes).containsExactly(200, 409, 409, 409, 409, 409);
        }
        assertThat(seatsTaken()).isEqualTo(1);
    }

    @Test
    void sameSeatOnAnotherDateIsFree() {
        assertThat(patron().pay(ISSUE, booking("CARD", "D3")).status()).isEqualTo(200);
        Map<String, Object> nextDay = booking("CARD", "D3");
        nextDay.put("showDate", java.time.LocalDate.now().plusDays(3).toString());
        assertThat(patron().pay(ISSUE, nextDay).status()).isEqualTo(200);
    }

    @Test
    void unknownSeatsMoviesAndPastDatesAreRejected() {
        Client c = patron();
        assertThat(c.pay(ISSUE, booking("CARD", "Z99")).status()).isEqualTo(400);
        assertThat(c.pay(ISSUE, booking("CARD", "A2", "A2")).status()).isEqualTo(400);
        Map<String, Object> past = booking("CARD", "A2");
        past.put("showDate", "2020-01-01");
        assertThat(c.pay(ISSUE, past).status()).isEqualTo(400);
        Map<String, Object> ghost = booking("CARD", "A2");
        ghost.put("movieTitle", "No Such Film");
        assertThat(c.pay(ISSUE, ghost).status()).isEqualTo(404);
    }

    @Test
    void aHoldKeepsOthersOutAndOnlyItsOwnerMayReleaseIt() {
        Client a = patron();
        Client b = patron();
        Reply hold = a.post("/api/v1/tickets/lock", booking("CARD", "B3", "B4"));
        assertThat(hold.status()).isEqualTo(200);
        String token = hold.body().get("lockToken").asText();

        assertThat(b.post("/api/v1/tickets/lock", booking("CARD", "B4")).status()).isEqualTo(409);
        assertThat(b.pay(ISSUE, booking("CARD", "B4")).status()).isEqualTo(409);
        assertThat(b.post("/api/v1/tickets/unlock", Map.of("lockToken", token)).body().get("released").asBoolean()).isFalse();

        Map<String, Object> changed = booking("CARD", "B4");
        changed.put("replaceLockToken", token);
        assertThat(a.post("/api/v1/tickets/lock", changed).status()).isEqualTo(200);
        assertThat(b.pay(ISSUE, booking("CARD", "B3")).status()).isEqualTo(200);
        assertThat(a.pay(ISSUE, booking("CARD", "B4")).status()).isEqualTo(200);
    }

    @Test
    void ticketsArePrivate() {
        Client a = patron();
        Client b = patron();
        String id = a.pay(ISSUE, booking("CARD", "A3")).body().get("ticketId").asText();
        assertThat(b.get("/api/v1/tickets/" + id).status()).isEqualTo(404);
        assertThat(b.delete("/api/v1/tickets/" + id).status()).isEqualTo(404);
        assertThat(b.get("/api/v1/tickets").body()).isEmpty();
        assertThat(a.get("/api/v1/tickets").body()).hasSize(1);
    }

    @Test
    void cancellingRefundsOnceAndFreesTheSeat() {
        Client c = patron();
        fund(c, "50.00");
        String id = c.pay(ISSUE, booking("WALLET", "A2")).body().get("ticketId").asText();
        assertThat(c.delete("/api/v1/tickets/" + id).status()).isEqualTo(200);
        assertThat(c.delete("/api/v1/tickets/" + id).status()).isEqualTo(409);
        assertThat(balance(c)).isEqualByComparingTo("50.00");
        assertThat(seatsTaken()).isZero();
    }

    @Test
    void cardPurchasesAreNotRefundedIntoTheWallet() {
        Client c = patron();
        String id = c.pay(ISSUE, booking("CARD", "A2")).body().get("ticketId").asText();
        Reply r = c.delete("/api/v1/tickets/" + id);
        assertThat(r.body().get("refundMethod").asText()).isEqualTo("CARD");
        assertThat(balance(c)).isEqualByComparingTo("0");
    }

    @Test
    void theGateChecksTheQrCodeAndAdmitsOnce() {
        Client c = patron();
        Client usher = signedIn("AUDITORIUM_USHER", "SCAN_GATE_PASS");
        Reply t = c.pay(ISSUE, booking("CARD", "A2"));
        String id = t.body().get("ticketId").asText();
        String qr = t.body().get("qrPayload").asText();
        String gate = "/api/v1/tickets/validate";

        assertThat(usher.post(gate, Map.of("ticketId", id, "qrToken", "forged")).body().get("valid").asBoolean()).isFalse();
        assertThat(usher.post(gate, Map.of("ticketId", id, "qrToken", qr)).body().get("valid").asBoolean()).isTrue();
        assertThat(usher.post(gate, Map.of("ticketId", id, "qrToken", qr)).body().get("valid").asBoolean()).isFalse();
        assertThat(c.delete("/api/v1/tickets/" + id).status()).isEqualTo(409);
    }

    @Test
    void promoIsAppliedByTheServerAndAFailedPaymentDoesNotUseItUp() {
        int before = jdbc.queryForObject("SELECT used_count FROM promotions WHERE promo_code = 'SQUAD3'", Integer.class);
        Map<String, Object> b = booking("WALLET", "A2", "A3", "A4"); // 3 x 18.40 = 55.20, less 15%
        b.put("promoCode", "SQUAD3");
        Client c = patron();
        assertThat(c.pay(ISSUE, b).status()).isEqualTo(402);
        fund(c, "100.00");
        assertThat(c.pay(ISSUE, b).body().get("totalPaid").decimalValue()).isEqualByComparingTo("46.92");
        int after = jdbc.queryForObject("SELECT used_count FROM promotions WHERE promo_code = 'SQUAD3'", Integer.class);
        assertThat(after - before).isEqualTo(1);
    }

    private int seatsTaken() {
        int n = 0;
        for (var s : anonymous().get("/api/v1/tickets/seats?movie=" + movie.replace(" ", "%20") + "&showtime=7:30%20PM&format=IMAX%2070mm"
                + "&cinemaId=flagship-lincoln&date=" + java.time.LocalDate.now().plusDays(2)).body().get("occupiedSeats")) n++;
        return n;
    }
}
