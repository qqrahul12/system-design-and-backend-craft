package com.skills.ai.split;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record SplitExpense(
        String id,
        String name,
        BigDecimal totalAmount,
        String paidByUserId,
        String paidByUserName,
        SplitExpenseType expenseType,
        String groupId,
        String referenceType,
        String referenceId,
        List<UserShare> shares,
        Instant createdAt
) {}
