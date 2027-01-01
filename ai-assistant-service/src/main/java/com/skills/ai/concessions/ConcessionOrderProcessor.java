package com.skills.ai.concessions;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.concessions.ConcessionsService.Discount;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.patterns.template.OrderProcessingTemplate;
import com.skills.ai.util.JsonUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The food order steps for {@link OrderProcessingTemplate}. */
@Component
class ConcessionOrderProcessor extends OrderProcessingTemplate<ConcessionOrderProcessor.Order, ConcessionOrder> {

    record Order(List<ConcessionOrder.Line> lines, String deliverySeat, Discount discount) {}

    private static final int PREPARATION_MINUTES = 8;

    private final JdbcTemplate jdbc;
    private final ConcessionPricing pricing;

    ConcessionOrderProcessor(PaymentAdapterRegistry payments, TransactionTemplate transaction, JdbcTemplate jdbc,
                             ConcessionPricing pricing) {
        super(payments, transaction);
        this.jdbc = jdbc;
        this.pricing = pricing;
    }

    @Override
    protected String newReference() {
        return "FB-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
    }

    @Override
    protected BigDecimal price(UserProfile buyer, Order order) {
        return pricing.quote(order.lines(), order.discount()).total();
    }

    @Override
    protected String describe(Order order) {
        return "Food order to " + order.deliverySeat();
    }

    @Override
    protected ConcessionOrder record(UserProfile buyer, String orderId, Order order, BigDecimal amount,
                                     PaymentMethod method, String paymentReference) {
        Instant now = Instant.now();
        jdbc.update("INSERT INTO concession_orders (order_id, user_id, items_json, delivery_seat, total_amount, payment_method, "
                        + "payment_ref, status, estimated_minutes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'PREPARING', ?, ?)",
                orderId, buyer.userId(), JsonUtils.toJson(order.lines()), order.deliverySeat(), amount, method.name(),
                paymentReference, PREPARATION_MINUTES, Timestamp.from(now));
        return new ConcessionOrder(orderId, buyer.userId(), order.lines(), amount, method.name(), order.deliverySeat(),
                "PREPARING", PREPARATION_MINUTES, now);
    }
}
