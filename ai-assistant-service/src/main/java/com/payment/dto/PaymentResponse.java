package com.payment.dto;

public record PaymentResponse(boolean success, String transactionId, String statusMessage) {}
