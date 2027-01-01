package com.skills.request;

import com.skills.util.ExpenseType;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.hibernate.validator.constraints.UniqueElements;

import java.math.BigDecimal;
import java.util.List;

public record CreateExpenseRequest(
        @NotNull(message = "Expense type is required")
        ExpenseType expenseType,
        @NotBlank(message = "Expense name cannot be blank")
        String name,
        @NotNull(message = "Expense amount is required")
        @Positive(message = "Expense amount must be greater than zero")
        @Digits(integer = 12, fraction = 2, message = "Expense amount must have at most 12 digits and 2 decimals")
        BigDecimal amount,
        @NotBlank(message = "Expense must have a payer")
        String paidBy,
        @NotEmpty(message = "Expense must have at least one user")
        @UniqueElements(message = "A user can only be listed once")
        List<@NotBlank(message = "userId can't be blank") String> userIds,
        String groupId
) {}
