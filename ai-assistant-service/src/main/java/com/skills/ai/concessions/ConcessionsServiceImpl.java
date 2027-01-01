package com.skills.ai.concessions;

import com.fasterxml.jackson.core.type.TypeReference;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.cache.RedisCache;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.util.AfterCommit;
import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiException;
import com.skills.ai.web.EventBroadcaster;
import com.skills.ai.web.LiveStreams;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static com.skills.ai.persistence.queries.ConcessionSqlQueries.*;

@Service
public class ConcessionsServiceImpl implements ConcessionsService {

    private static final String MENU_KEY = "cinemind:concessions:menu:v2";
    private static final Duration MENU_TTL = Duration.ofMinutes(30);
    /** Allowed statuses and the minutes left at each. */
    private static final Map<String, Integer> STATUSES = Map.of(
            "PREPARING", 8, "PLATED", 3, "READY", 3, "OUT_FOR_DELIVERY", 1, "DELIVERED", 0);

    private final JdbcTemplate jdbc;
    private final RedisCache cache;
    private final ConcessionPricing pricing;
    private final ConcessionOrderProcessor checkout;
    private final EventBroadcaster<ConcessionOrder> broadcaster;

    ConcessionsServiceImpl(JdbcTemplate jdbc, StringRedisTemplate redis, ConcessionPricing pricing,
                           ConcessionOrderProcessor checkout, LiveStreams streams,
                           @Qualifier("orderEventsTopic") ChannelTopic topic) {
        this.jdbc = jdbc;
        this.cache = RedisCache.of(redis);
        this.pricing = pricing;
        this.checkout = checkout;
        this.broadcaster = streams.open(topic, ConcessionOrder.class);
    }

    @Override
    public Flux<ConcessionOrder> orderEvents() {
        return broadcaster.events();
    }

    // ------------------------------------------------------------------ orders

    @Override
    public Quote quote(List<CartLine> cart, Discount discount) {
        return pricing.quote(pricing.resolve(cart), discount);
    }

    @Override
    public ConcessionOrder placeOrder(UserProfile buyer, List<CartLine> cart, String deliverySeat, Discount discount, PaymentMethod method) {
        if (method == null) throw ApiException.badRequest("Choose how to pay.");
        if (deliverySeat == null || deliverySeat.isBlank() || deliverySeat.length() > 255) {
            throw ApiException.badRequest("Tell us which seat or counter to bring this to.");
        }
        ConcessionOrder order = checkout.process(buyer,
                new ConcessionOrderProcessor.Order(pricing.resolve(cart), deliverySeat.trim(), discount), method);
        broadcaster.publish(order);
        return order;
    }

    @Override
    @Transactional
    public ConcessionOrder updateOrderStatus(String orderId, String newStatus) {
        String status = newStatus == null ? "" : newStatus.trim().toUpperCase(Locale.ROOT);
        Integer minutes = STATUSES.get(status);
        if (minutes == null) throw ApiException.badRequest("Status must be one of " + STATUSES.keySet().stream().sorted().toList() + ".");
        if (jdbc.update(UPDATE_ORDER_STATUS, status, minutes, orderId) == 0) throw ApiException.notFound("Order not found.");
        ConcessionOrder updated = jdbc.query(SELECT_ORDER + "WHERE order_id = ?", ConcessionsServiceImpl::mapOrder, orderId).get(0);
        broadcaster.publish(updated);
        return updated;
    }

    @Override
    public List<ConcessionOrder> listOwn(UserProfile user) {
        return jdbc.query(SELECT_ORDER + "WHERE user_id = ? ORDER BY created_at DESC LIMIT 200",
                ConcessionsServiceImpl::mapOrder, user.userId());
    }

    @Override
    public List<ConcessionOrder> listAll() {
        return jdbc.query(SELECT_ORDER + "ORDER BY created_at DESC LIMIT 500", ConcessionsServiceImpl::mapOrder);
    }

    // ------------------------------------------------------------------ menu

    @Override
    public List<ConcessionItem> getMenu() {
        Optional<List<ConcessionItem>> cached = cache.getAndDeserialize(MENU_KEY,
                raw -> JsonUtils.getMapper().readValue(raw, new TypeReference<List<ConcessionItem>>() {}));
        if (cached.isPresent()) return cached.get();
        List<ConcessionItem> items = jdbc.query(SELECT_ALL_ITEMS, ConcessionsServiceImpl::mapItem);
        cache.serializeAndSet(MENU_KEY, items, JsonUtils::toJson, MENU_TTL);
        return items;
    }

    @Override
    @Transactional
    public ConcessionItem saveItem(ConcessionItem item) {
        if (item == null || item.name() == null || item.name().isBlank() || item.category() == null || item.category().isBlank()
                || item.price() == null || item.price().signum() <= 0 || item.price().stripTrailingZeros().scale() > 2) {
            throw ApiException.badRequest("An item needs a name, a category and a price above zero.");
        }
        String id = item.id() == null || item.id().isBlank() ? "cns-" + UUID.randomUUID().toString().substring(0, 8) : item.id();
        ConcessionItem saved = new ConcessionItem(id, item.name(), item.category(), item.price(), item.calories(),
                item.icon() == null ? "🍿" : item.icon(), item.dietary() == null ? List.of() : item.dietary(),
                item.genrePairings() == null ? List.of() : item.genrePairings(), item.description(), item.isInStock());
        jdbc.update(UPSERT_ITEM, id, saved.name(), saved.category(), saved.price(), saved.calories(), saved.icon(),
                String.join(", ", saved.dietary()), String.join(", ", saved.genrePairings()), saved.description(), saved.isInStock());
        menuChanged();
        return saved;
    }

    @Override
    @Transactional
    public List<ConcessionItem> saveItems(List<ConcessionItem> items) {
        return items.stream().map(this::saveItem).toList();
    }

    @Override
    @Transactional
    public Optional<ConcessionItem> toggleStock(String itemId, boolean inStock) {
        if (jdbc.update(UPDATE_ITEM_STOCK, inStock, itemId) == 0) return Optional.empty();
        menuChanged();
        return jdbc.query(SELECT_ITEM_BY_ID, ConcessionsServiceImpl::mapItem, itemId).stream().findFirst();
    }

    @Override
    @Transactional
    public boolean deleteItem(String itemId) {
        boolean deleted = jdbc.update(DELETE_ITEM, itemId) > 0;
        if (deleted) menuChanged();
        return deleted;
    }

    /** Evicts only after commit; earlier, another request could put the old menu back. */
    private void menuChanged() {
        AfterCommit.run(() -> cache.evict(MENU_KEY));
    }

    // ------------------------------------------------------------------ suggestions

    /** A snack and a drink that suit the genre. Shown at the real price: there is no bundle discount. */
    @Override
    public List<ConcessionCombo> recommendCombos(String movieGenre, int partySize) {
        String genre = movieGenre == null || movieGenre.isBlank() ? "Sci-Fi" : movieGenre.trim();
        List<ConcessionItem> available = getMenu().stream().filter(ConcessionItem::isInStock)
                .sorted((a, b) -> Boolean.compare(suits(b, genre), suits(a, genre))).toList();
        List<ConcessionCombo> combos = new ArrayList<>();

        Optional<ConcessionItem> snack = available.stream().filter(i -> !isDrink(i)).findFirst();
        Optional<ConcessionItem> drink = available.stream().filter(ConcessionsServiceImpl::isDrink).findFirst();
        if (snack.isPresent() && drink.isPresent()) {
            List<ConcessionItem> items = new ArrayList<>(List.of(snack.get(), drink.get()));
            if (partySize >= 3) available.stream().filter(i -> !items.contains(i)).findFirst().ifPresent(items::add);
            combos.add(combo("cmb-pairing", genre + " Pairing", items,
                    snack.get().name() + " with " + drink.get().name() + ".", genre));
        }
        Map<String, ConcessionItem> byCategory = new LinkedHashMap<>();
        available.forEach(i -> byCategory.putIfAbsent(i.category(), i));
        if (byCategory.size() >= 2) {
            combos.add(combo("cmb-tasting", "Tasting Flight", byCategory.values().stream().limit(3).toList(),
                    "One item from each part of the menu.", "Any"));
        }
        return combos;
    }

    private static ConcessionCombo combo(String id, String name, List<ConcessionItem> items, String why, String genre) {
        BigDecimal price = items.stream().map(ConcessionItem::price).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new ConcessionCombo(id, name, items, price, price, BigDecimal.ZERO, why, genre);
    }

    private static boolean suits(ConcessionItem item, String genre) {
        return item.genrePairings() != null && item.genrePairings().stream().anyMatch(genre::equalsIgnoreCase);
    }

    private static boolean isDrink(ConcessionItem item) {
        return "BEVERAGES".equalsIgnoreCase(item.category());
    }

    // ------------------------------------------------------------------ rows

    private static List<String> csv(String value) {
        return value == null || value.isBlank() ? List.of()
                : Arrays.stream(value.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private static ConcessionItem mapItem(ResultSet rs, int row) throws SQLException {
        return new ConcessionItem(rs.getString("id"), rs.getString("name"), rs.getString("category"), rs.getBigDecimal("price"),
                rs.getInt("calories"), rs.getString("icon"), csv(rs.getString("dietary_tags_csv")),
                csv(rs.getString("genre_pairings_csv")), rs.getString("description"), rs.getBoolean("in_stock"));
    }

    private static ConcessionOrder mapOrder(ResultSet rs, int row) throws SQLException {
        // Orders from before this format used "qty" and had no item id.
        List<ConcessionOrder.Line> lines = JsonUtils.fromJsonListOfMaps(rs.getString("items_json")).stream().map(m -> {
            Object quantity = m.getOrDefault("quantity", m.getOrDefault("qty", 1));
            Object price = m.get("price");
            return new ConcessionOrder.Line((String) m.get("id"), String.valueOf(m.getOrDefault("name", "Item")),
                    quantity instanceof Number n ? n.intValue() : 1, price == null ? null : new BigDecimal(price.toString()));
        }).toList();
        Timestamp created = rs.getTimestamp("created_at");
        return new ConcessionOrder(rs.getString("order_id"), rs.getString("user_id"), lines, rs.getBigDecimal("total_amount"),
                rs.getString("payment_method"), rs.getString("delivery_seat"), rs.getString("status"),
                rs.getInt("estimated_minutes"), created == null ? null : created.toInstant());
    }
}
