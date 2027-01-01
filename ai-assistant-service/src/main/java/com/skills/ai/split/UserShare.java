package com.skills.ai.split;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.math.BigDecimal;
import java.time.Instant;

public record UserShare(
        String userId,
        String userName,
        BigDecimal shareAmount,
        @JsonProperty("isPaid") boolean isPaid,
        String paymentMethod, // HOST_DIRECT, WALLET, CARD, PENDING
        Instant paidAt
) {}
