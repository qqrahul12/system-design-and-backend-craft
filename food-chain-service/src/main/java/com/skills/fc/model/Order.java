package com.skills.fc.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "orders")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Order {

    @GeneratedValue
    @Id
    UUID orderId;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    List<OrderItem> orderItemList = new ArrayList<>();

    LocalDateTime orderTime;

    UUID customerId;
    @Column(precision = 19, scale = 2)
    BigDecimal orderAmount;

    /** Takes ownership of the items and prices the order from their menu prices. */
    public Order(List<OrderItem> items, UUID customerId) {
        for (OrderItem item : items) {
            item.setOrder(this);
            this.orderItemList.add(item);
        }
        this.customerId = customerId;
        this.orderAmount = items.stream().map(OrderItem::lineAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        this.orderTime = LocalDateTime.now();
    }
}
