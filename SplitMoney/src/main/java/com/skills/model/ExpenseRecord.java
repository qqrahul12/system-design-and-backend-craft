package com.skills.model;

import com.skills.util.ExpenseType;

import java.math.BigDecimal;
import java.util.List;

public record ExpenseRecord(String expenseId, ExpenseType type, BigDecimal amount, String name, String paidBy, List<Share> shares) {

    public record Share(String userId, BigDecimal amount, boolean paid) {}

    public static ExpenseRecord fromExpense(Expense expense) {
        return new ExpenseRecord(expense.getId(), expense.getType(), expense.getAmount(), expense.getName(), expense.getPaidBy(),
                expense.getUserExpenseMappings().stream()
                        .map(m -> new Share(m.getUser().getId(), m.getShareAmount(), m.getIsPaid()))
                        .toList());
    }
}
