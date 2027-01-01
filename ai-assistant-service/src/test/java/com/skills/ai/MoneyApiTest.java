package com.skills.ai;

import com.skills.ai.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class MoneyApiTest extends IntegrationTest {

    private static final String ORDER = "/api/v1/concessions/order";

    @BeforeEach
    void menu() {
        jdbc.update("INSERT INTO concession_items (id, name, category, price, in_stock) VALUES "
                + "('t-pop','Popcorn','POPCORN',10.00,TRUE), ('t-out','Sold Out','SNACKS',5.00,FALSE) ON CONFLICT (id) DO NOTHING");
    }

    private Map<String, Object> order(String method, String item, int qty) {
        return new HashMap<>(Map.of("items", List.of(Map.of("id", item, "quantity", qty, "price", 0.01)),
                "deliverySeat", "C3", "total", 0.01, "paymentMethod", method));
    }

    @Test
    void foodIsPricedByTheServerWithTax() {
        Client c = patron();
        fund(c, "50.00");
        Reply r = c.pay(ORDER, order("WALLET", "t-pop", 2));
        assertThat(r.status()).isEqualTo(201);
        assertThat(r.body().get("totalAmount").decimalValue()).isEqualByComparingTo("21.60");
        assertThat(balance(c)).isEqualByComparingTo("28.40");
    }

    @Test
    void badFoodOrdersAreRejected() {
        Client c = patron();
        assertThat(c.pay(ORDER, order("CARD", "t-pop", -3)).status()).isEqualTo(400);
        assertThat(c.pay(ORDER, order("CARD", "t-out", 1)).status()).isEqualTo(409);
        assertThat(c.pay(ORDER, order("CASH", "t-pop", 1)).status()).isEqualTo(403);
        Map<String, Object> comp = order("CARD", "t-pop", 1);
        comp.put("discountType", "VIP_COMP");
        assertThat(c.pay(ORDER, comp).status()).isEqualTo(403);
        assertThat(c.post(ORDER, order("CARD", "t-pop", 1)).status()).isEqualTo(400);
    }

    @Test
    void patronsSeeOnlyTheirOwnFoodOrders() {
        Client a = patron();
        a.pay(ORDER, order("CARD", "t-pop", 1));
        assertThat(a.get("/api/v1/concessions/orders").body()).hasSize(1);
        assertThat(patron().get("/api/v1/concessions/orders").body()).isEmpty();
    }

    @Test
    void topUpIsExactAndAppliedOnce() {
        Client c = patron();
        Map<String, Object> body = Map.of("amount", 0.10, "paymentMethod", "CARD");
        c.pay("/api/v1/wallet/topup", body, "k1");
        c.pay("/api/v1/wallet/topup", body, "k1");
        c.pay("/api/v1/wallet/topup", body, "k2");
        c.pay("/api/v1/wallet/topup", body, "k3");
        assertThat(balance(c)).isEqualByComparingTo("0.30");
        assertThat(c.post("/api/v1/wallet/topup", body).status()).isEqualTo(400);
        assertThat(c.pay("/api/v1/wallet/topup", Map.of("amount", -5, "paymentMethod", "CARD")).status()).isEqualTo(400);
    }

    @Test
    void currencyCannotChangeTheValueOfABalance() {
        Client c = patron();
        fund(c, "20.00");
        assertThat(c.post("/api/v1/wallet/currency", Map.of("currency", "JPY")).status()).isEqualTo(409);
    }

    @Test
    void goodwillCreditGoesToTheCustomer() {
        Client customer = patron();
        Map<String, Object> body = Map.of("recipientEmail", customer.email, "amount", 15, "reason", "Projector fault");
        assertThat(patron().pay("/api/v1/wallet/comp", body).status()).isEqualTo(403);
        Client manager = signedIn("CINEMA_MANAGER", "MANAGE_THEATRE");
        assertThat(manager.pay("/api/v1/wallet/comp", body).status()).isEqualTo(200);
        assertThat(balance(customer)).isEqualByComparingTo("15.00");
        assertThat(balance(manager)).isEqualByComparingTo("0");
    }

    @Test
    void splitSharesAddUpAndSettlingPaysTheHostOnce() {
        Client host = patron();
        Client friend = patron();
        Client third = patron();
        fund(friend, "50.00");
        String hostId = splitId(host), friendId = splitId(friend), thirdId = splitId(third);

        Reply e = host.post("/api/v1/split/create", Map.of("name", "Night out", "totalAmount", 100.00,
                "paidByUserId", friendId, "memberUserIds", List.of(hostId, friendId, thirdId)));
        assertThat(e.status()).isEqualTo(200);
        assertThat(e.body().get("paidByUserId").asText()).isEqualTo(hostId);
        BigDecimal sum = BigDecimal.ZERO;
        for (var s : e.body().get("shares")) sum = sum.add(s.get("shareAmount").decimalValue());
        assertThat(sum).isEqualByComparingTo("100.00");

        Map<String, Object> settle = Map.of("expenseId", e.body().get("id").asText(), "paymentMethod", "WALLET", "debtorUserId", thirdId);
        assertThat(friend.pay("/api/v1/split/settle", settle).status()).isEqualTo(200);
        assertThat(friend.pay("/api/v1/split/settle", settle).status()).isEqualTo(409);
        assertThat(balance(friend).add(balance(host))).isEqualByComparingTo("50.00");
        assertThat(balance(host)).isBetween(new BigDecimal("33.33"), new BigDecimal("33.34"));

        assertThat(patron().get("/api/v1/split/expenses").body()).isEmpty();
        assertThat(host.post("/api/v1/split/create", Map.of("name", "No amount", "memberUserIds", List.of(friendId))).status()).isEqualTo(400);
    }

    private String splitId(Client c) {
        for (var u : c.get("/api/v1/split/users").body()) {
            if (c.email.equals(u.path("email").asText())) return u.get("id").asText();
        }
        throw new AssertionError("caller is missing from /split/users");
    }

    @Test
    void sessionsArePrivate() {
        Client a = patron();
        Client b = patron();
        String id = "ses-" + System.nanoTime();
        Map<String, Object> s = Map.of("sessionId", id, "title", "Private", "type", "CHAT", "interactionCount", 1,
                "lastPreview", "secret", "events", List.of());
        assertThat(a.post("/api/v1/sessions", s).status()).isEqualTo(200);
        assertThat(b.get("/api/v1/sessions/" + id).status()).isEqualTo(404);
        assertThat(b.get("/api/v1/sessions").body()).isEmpty();
        assertThat(b.post("/api/v1/sessions", s).status()).isEqualTo(404);
        assertThat(b.delete("/api/v1/sessions/" + id).status()).isEqualTo(404);
        assertThat(a.get("/api/v1/sessions").body()).hasSize(1);
    }
}
