package com.skills.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/** One participant's share of an expense. */
@Entity
@Table(name = "user_expense_mapping")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class UserExpenseMapping {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    @ManyToOne
    @JoinColumn(name = "expense_id")
    private Expense expense;

    @Column(precision = 19, scale = 2)
    private BigDecimal shareAmount;
    private Boolean isPaid;

    private String paidBy;

    UserExpenseMapping(User user, Expense expense, BigDecimal shareAmount, String paidBy) {
        this.user = user;
        this.expense = expense;
        this.shareAmount = shareAmount;
        this.paidBy = paidBy;
        this.isPaid = user.getId().equals(paidBy);
    }
}
