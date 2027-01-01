package com.skills.model;

import com.skills.util.ExpenseType;
import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Getter
@Entity
@Table(name = "expenses")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Expense {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;
    private ExpenseType type;
    private String name;
    @Column(precision = 19, scale = 2)
    private BigDecimal amount;
    private String paidBy;

    @ManyToOne
    @JoinColumn(name = "group_id")
    private Group group;

    @OneToMany(mappedBy = "expense", cascade = CascadeType.ALL)
    private List<UserExpenseMapping> userExpenseMappings = new ArrayList<>();

    /** Splits the amount equally between the participants. */
    public Expense(ExpenseType type, String name, BigDecimal amount, String paidBy, Group group, List<User> participants) {
        this.type = type;
        this.name = name;
        this.amount = amount;
        this.paidBy = paidBy;
        this.group = group;
        List<BigDecimal> shares = ShareSplitter.split(amount, participants.size());
        for (int i = 0; i < participants.size(); i++) {
            userExpenseMappings.add(new UserExpenseMapping(participants.get(i), this, shares.get(i), paidBy));
        }
    }

    public boolean involves(String userId) {
        return paidBy.equals(userId) || userExpenseMappings.stream().anyMatch(m -> m.getUser().getId().equals(userId));
    }
}
