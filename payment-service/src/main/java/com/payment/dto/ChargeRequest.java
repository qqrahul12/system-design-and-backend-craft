package com.payment.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public record ChargeRequest(
        @NotBlank String bookingId,
        @NotNull @Positive @Digits(integer = 12, fraction = 2) BigDecimal amount
) {}
