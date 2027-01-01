package com.skills.fc.requestDTO;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.util.UUID;

public record OrderItemRequest(@NotNull UUID id, @Positive int qty) {
}
