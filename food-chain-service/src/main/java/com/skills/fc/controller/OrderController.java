package com.skills.fc.controller;

import com.skills.fc.exception.MenuItemNotFound;
import com.skills.fc.exception.OutOfStockException;
import com.skills.fc.requestDTO.CreateOrderRequest;
import com.skills.fc.requestDTO.OrderResponse;
import com.skills.fc.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RequiredArgsConstructor
@RestController
@RequestMapping("/orders")
public class OrderController {

    private final OrderService orderService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createOrder(@RequestBody @Valid CreateOrderRequest request) {
        return orderService.createOrder(request);
    }

    @ExceptionHandler(MenuItemNotFound.class)
    public ResponseEntity<String> handleItemNotFound(MenuItemNotFound e) {
        return new ResponseEntity<>(e.getMessage(), HttpStatus.NOT_FOUND);
    }

    @ExceptionHandler(OutOfStockException.class)
    public ResponseEntity<String> handleOutOfStock(OutOfStockException e) {
        return new ResponseEntity<>(e.getMessage(), HttpStatus.CONFLICT);
    }
}
