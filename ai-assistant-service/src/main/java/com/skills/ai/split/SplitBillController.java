package com.skills.ai.split;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.skills.ai.auth.AuthService;
import com.skills.ai.idempotency.IdempotentPayment;
import com.skills.ai.patterns.adapter.PaymentMethod;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** Shared bills for the signed-in user. The payer and the debtor are always the caller. */
@RestController
@RequestMapping("/api/v1/split")
@RequiredArgsConstructor
public class SplitBillController {

    public record GroupRequest(String name, String description, @JsonAlias("memberUserIds") List<String> memberIds) {}
    public record CreateRequest(String name, BigDecimal totalAmount, List<String> memberUserIds,
                                String referenceType, String referenceId) {}
    public record SettleRequest(String expenseId, PaymentMethod paymentMethod) {}

    private final SplitMoneyService splits;
    private final AuthService auth;

    @GetMapping("/users")
    public List<SplitUser> users() {
        return splits.listUsers(auth.requireAuthenticated());
    }

    @GetMapping("/groups")
    public List<SplitGroup> groups() {
        return splits.listGroups(auth.requireAuthenticated());
    }

    @PostMapping("/groups")
    public SplitGroup createGroup(@RequestBody GroupRequest r) {
        return splits.createGroup(auth.requireAuthenticated(), r.name(), r.description(), r.memberIds());
    }

    @GetMapping("/expenses")
    public List<SplitExpense> expenses() {
        return splits.listExpenses(auth.requireAuthenticated());
    }

    @PostMapping("/create")
    public SplitExpense create(@RequestBody CreateRequest r) {
        return splits.splitBill(auth.requireAuthenticated(), r.name(), r.totalAmount(), r.memberUserIds(),
                r.referenceType(), r.referenceId());
    }

    @IdempotentPayment
    @PostMapping("/settle")
    public Map<String, Object> settle(@RequestBody SettleRequest r) {
        UserShare share = splits.settle(auth.requireAuthenticated(), r.expenseId(), r.paymentMethod());
        return Map.of("status", "SETTLED", "expenseId", r.expenseId(), "amountSettled", share.shareAmount(),
                "paymentMethod", share.paymentMethod(), "settledAt", share.paidAt());
    }

    @GetMapping("/balances")
    public SplitBalanceSummary balances() {
        return splits.balances(auth.requireAuthenticated());
    }
}
