package com.skills.fc.requestDTO;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.UUID;

/** The order amount is not part of the request: the server prices the order from the menu. */
public record CreateOrderRequest(@NotEmpty List<@Valid @NotNull OrderItemRequest> orderItemList, @NotNull UUID customerId) {
}
