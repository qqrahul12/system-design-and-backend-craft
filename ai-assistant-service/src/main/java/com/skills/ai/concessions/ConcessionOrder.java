package com.skills.ai.concessions;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ConcessionOrder(
        String orderId,
        String userId,
        List<Line> items,
        BigDecimal totalAmount,
        String paymentMethod,
        String deliverySeat,
        String status, // PREPARING, PLATED, READY, OUT_FOR_DELIVERY, DELIVERED
        int estimatedMinutes,
        Instant createdAt
) {
    public record Line(String id, String name, int quantity, BigDecimal price) {}
}
