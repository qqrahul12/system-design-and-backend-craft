package com.skills.fc.requestDTO;

import com.skills.fc.model.Order;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record OrderResponse(UUID orderId, UUID customerId, LocalDateTime orderTime, BigDecimal orderAmount, List<Item> items) {

    public record Item(UUID menuItemId, String name, int qty) {}

    public static OrderResponse from(Order order) {
        return new OrderResponse(order.getOrderId(), order.getCustomerId(), order.getOrderTime(), order.getOrderAmount(),
                order.getOrderItemList().stream()
                        .map(i -> new Item(i.getMenuItem().getMenuItemId(), i.getMenuItem().getName(), i.getOrderQuantity()))
                        .toList());
    }
}
