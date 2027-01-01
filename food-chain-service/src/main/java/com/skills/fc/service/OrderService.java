package com.skills.fc.service;

import com.skills.fc.exception.MenuItemNotFound;
import com.skills.fc.model.MenuItem;
import com.skills.fc.model.Order;
import com.skills.fc.model.OrderItem;
import com.skills.fc.repository.MenuRepository;
import com.skills.fc.repository.OrderRepository;
import com.skills.fc.requestDTO.CreateOrderRequest;
import com.skills.fc.requestDTO.OrderItemRequest;
import com.skills.fc.requestDTO.OrderResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class OrderService {
    private final OrderRepository orderRepository;
    private final MenuRepository menuRepository;

    /** Any exception rolls back every stock change made so far. */
    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request) {
        // Lock rows in a fixed order, so two orders for the same items cannot deadlock.
        List<OrderItemRequest> lines = request.orderItemList().stream()
                .sorted(Comparator.comparing(OrderItemRequest::id))
                .toList();
        List<OrderItem> orderItems = new ArrayList<>();
        for (OrderItemRequest line : lines) {
            MenuItem menuItem = menuRepository.findByIdForUpdate(line.id())
                    .orElseThrow(() -> new MenuItemNotFound(line.id()));
            menuItem.reduceStock(line.qty());
            orderItems.add(new OrderItem(menuItem, line.qty()));
        }
        return OrderResponse.from(orderRepository.save(new Order(orderItems, request.customerId())));
    }
}
