package com.skills.ai.split;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentGatewayAdapter;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.util.AfterCommit;
import com.skills.ai.wallet.WalletService;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static com.skills.ai.persistence.queries.SplitMoneySqlQueries.*;

@Service
@RequiredArgsConstructor
public class SplitMoneyServiceImpl implements SplitMoneyService {

    private static final BigDecimal MAX_TOTAL = new BigDecimal("10000");
    private static final int MAX_MEMBERS = 50;

    private final JdbcTemplate jdbc;
    private final WalletService wallets;
    private final PaymentAdapterRegistry payments;
    private final AuthService auth;

    @Override
    @Transactional
    public List<SplitUser> listUsers(UserProfile caller) {
        String self = memberFor(caller).id();
        return jdbc.query(SELECT_ALL_USERS, SplitMoneyServiceImpl::mapUser).stream()
                .map(u -> u.id().equals(self) ? u : withoutContact(u)).toList();
    }

    @Override
    @Transactional
    public List<SplitGroup> listGroups(UserProfile caller) {
        String self = memberFor(caller).id();
        return jdbc.query(SELECT_GROUPS_OF_USER, (rs, i) -> new SplitGroup(rs.getString("id"), rs.getString("name"),
                rs.getString("description"), List.of(), rs.getTimestamp("created_at").toInstant()), self)
                .stream().map(g -> new SplitGroup(g.id(), g.name(), g.description(), membersOf(g.id()), g.createdAt())).toList();
    }

    @Override
    @Transactional
    public SplitGroup createGroup(UserProfile caller, String name, String description, List<String> memberIds) {
        if (name == null || name.isBlank()) throw ApiException.badRequest("The group needs a name.");
        Set<String> ids = new LinkedHashSet<>(List.of(memberFor(caller).id()));
        if (memberIds != null) ids.addAll(memberIds);
        members(ids);
        String id = "grp-" + UUID.randomUUID();
        Instant now = Instant.now();
        jdbc.update(INSERT_GROUP, id, name.trim(), description, Timestamp.from(now));
        ids.forEach(member -> jdbc.update(INSERT_GROUP_MEMBER_IF_NOT_EXISTS, id, member));
        return new SplitGroup(id, name.trim(), description, membersOf(id), now);
    }

    @Override
    @Transactional
    public SplitExpense splitBill(UserProfile caller, String name, BigDecimal total, List<String> memberIds,
                                  String referenceType, String referenceId) {
        if (name == null || name.isBlank()) throw ApiException.badRequest("The bill needs a name.");
        if (total == null || total.signum() <= 0 || total.stripTrailingZeros().scale() > 2 || total.compareTo(MAX_TOTAL) > 0) {
            throw ApiException.badRequest("Enter the total of the bill, up to $10,000.");
        }
        if (memberIds == null || memberIds.isEmpty()) throw ApiException.badRequest("Choose who shares the bill.");
        SplitUser payer = memberFor(caller);
        List<SplitUser> members = members(new LinkedHashSet<>(memberIds));
        if (members.stream().allMatch(m -> m.id().equals(payer.id()))) {
            throw ApiException.badRequest("Choose at least one other person.");
        }

        long cents = total.movePointRight(2).longValueExact();
        int count = members.size();
        if (cents < count) throw ApiException.badRequest("The bill is too small to split between " + count + " people.");

        String id = "EXP-" + UUID.randomUUID();
        Instant now = Instant.now();
        String type = referenceType == null || referenceType.isBlank() ? "CUSTOM" : referenceType;
        jdbc.update(INSERT_EXPENSE, id, null, name.trim(), total, payer.id(), payer.getFullName(),
                SplitExpenseType.EQUAL.name(), type, referenceId, Timestamp.from(now));
        List<UserShare> shares = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            SplitUser member = members.get(i);
            // The first few people pay one cent more, so the shares add up exactly.
            BigDecimal amount = BigDecimal.valueOf(cents / count + (i < cents % count ? 1 : 0), 2);
            boolean host = member.id().equals(payer.id());
            UserShare share = new UserShare(member.id(), member.getFullName(), amount, host, host ? "HOST_DIRECT" : "PENDING",
                    host ? now : null);
            jdbc.update(INSERT_SHARE, "SHR-" + UUID.randomUUID(), id, share.userId(), share.userName(), amount, host,
                    share.paymentMethod(), host ? Timestamp.from(now) : null);
            shares.add(share);
        }
        return new SplitExpense(id, name.trim(), total, payer.id(), payer.getFullName(), SplitExpenseType.EQUAL, null, type,
                referenceId, shares, now);
    }

    @Override
    @Transactional
    public List<SplitExpense> listExpenses(UserProfile caller) {
        return expensesOf(memberFor(caller).id());
    }

    @Override
    @Transactional
    public UserShare settle(UserProfile caller, String expenseId, PaymentMethod method) {
        if (method != PaymentMethod.WALLET && method != PaymentMethod.CARD) throw ApiException.badRequest("Pay with WALLET or CARD.");
        SplitUser debtor = memberFor(caller);
        UserShare share = jdbc.query(SELECT_SHARE_FOR_UPDATE, SplitMoneyServiceImpl::mapShare, expenseId, debtor.id())
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("You have no share in this bill."));
        if (share.isPaid()) throw ApiException.conflict("You have already settled this share.");

        Map<String, Object> expense = jdbc.queryForMap("SELECT name, paid_by_user_id FROM split_expenses WHERE id = ?", expenseId);
        String hostId = accountOf((String) expense.get("paid_by_user_id"));
        String label = "Share of " + expense.get("name");

        wallets.lockAll(caller.userId(), hostId);
        PaymentGatewayAdapter adapter = payments.get(method);
        String reference = adapter.charge(caller.userId(), expenseId, share.shareAmount(), label);
        if (adapter.external()) {
            AfterCommit.onRollback(() -> adapter.refund(caller.userId(), reference, share.shareAmount(), label + " failed"));
        }
        wallets.credit(hostId, share.shareAmount(), "SPLIT_RECEIVED", label + " from " + caller.fullName());

        Instant now = Instant.now();
        jdbc.update(UPDATE_SHARE_SETTLED, method.name(), Timestamp.from(now), expenseId, debtor.id());
        return new UserShare(share.userId(), share.userName(), share.shareAmount(), true, method.name(), now);
    }

    @Override
    @Transactional
    public SplitBalanceSummary balances(UserProfile caller) {
        String self = memberFor(caller).id();
        BigDecimal owedToMe = BigDecimal.ZERO;
        BigDecimal owedByMe = BigDecimal.ZERO;
        Map<String, BigDecimal> friends = new HashMap<>();
        for (SplitExpense expense : expensesOf(self)) {
            boolean host = expense.paidByUserId().equals(self);
            for (UserShare share : expense.shares()) {
                if (share.isPaid() || share.userId().equals(self) == host) continue;
                if (host) {
                    owedToMe = owedToMe.add(share.shareAmount());
                    friends.merge(share.userName(), share.shareAmount(), BigDecimal::add);
                } else {
                    owedByMe = owedByMe.add(share.shareAmount());
                    friends.merge(expense.paidByUserName(), share.shareAmount().negate(), BigDecimal::add);
                }
            }
        }
        return new SplitBalanceSummary(self, owedToMe, owedByMe, owedToMe.subtract(owedByMe), friends);
    }

    // ------------------------------------------------------------------ helpers

    /** The caller's entry in the squad directory, created on first use. */
    private SplitUser memberFor(UserProfile caller) {
        List<SplitUser> found = jdbc.query(SELECT_USER_FOR_ACCOUNT, SplitMoneyServiceImpl::mapUser,
                caller.userId(), caller.email(), caller.userId());
        if (!found.isEmpty()) return found.get(0);
        String[] name = caller.fullName().trim().split("\\s+", 2);
        jdbc.update(INSERT_USER_IF_NOT_EXISTS, caller.userId(), name[0], name.length > 1 ? name[1] : "", caller.email(), null,
                caller.avatarUrl());
        return jdbc.query(SELECT_USER_BY_ID, SplitMoneyServiceImpl::mapUser, caller.userId()).get(0);
    }

    private String accountOf(String memberId) {
        UserProfile account = auth.findById(memberId);
        if (account == null) {
            account = jdbc.query(SELECT_USER_BY_ID, SplitMoneyServiceImpl::mapUser, memberId).stream().findFirst()
                    .map(m -> auth.findProfileByEmail(m.email())).orElse(null);
        }
        if (account == null) throw ApiException.conflict("The person who paid has no account to receive the money.");
        return account.userId();
    }

    private List<SplitUser> members(Set<String> ids) {
        if (ids.size() > MAX_MEMBERS) throw ApiException.badRequest("At most " + MAX_MEMBERS + " people can share.");
        return ids.stream().map(id -> jdbc.query(SELECT_USER_BY_ID, SplitMoneyServiceImpl::mapUser, id).stream().findFirst()
                .orElseThrow(() -> ApiException.badRequest("One of these people does not exist."))).toList();
    }

    private List<SplitUser> membersOf(String groupId) {
        return jdbc.query(SELECT_GROUP_MEMBERS, SplitMoneyServiceImpl::mapUser, groupId).stream()
                .map(SplitMoneyServiceImpl::withoutContact).toList();
    }

    private List<SplitExpense> expensesOf(String memberId) {
        Map<String, List<UserShare>> shares = new HashMap<>();
        jdbc.query(SELECT_SHARES_OF_USERS_EXPENSES, rs -> {
            shares.computeIfAbsent(rs.getString("expense_id"), k -> new ArrayList<>()).add(mapShare(rs, 0));
        }, memberId, memberId);
        return jdbc.query(SELECT_EXPENSES_OF_USER, (rs, i) -> new SplitExpense(rs.getString("id"), rs.getString("name"),
                rs.getBigDecimal("total_amount"), rs.getString("paid_by_user_id"), rs.getString("paid_by_user_name"),
                SplitExpenseType.valueOf(rs.getString("expense_type")), rs.getString("group_id"), rs.getString("reference_type"),
                rs.getString("reference_id"), shares.getOrDefault(rs.getString("id"), List.of()),
                rs.getTimestamp("created_at").toInstant()), memberId, memberId);
    }

    private static SplitUser withoutContact(SplitUser u) {
        return new SplitUser(u.id(), u.firstName(), u.lastName(), null, null, u.avatarUrl());
    }

    private static SplitUser mapUser(ResultSet rs, int row) throws SQLException {
        return new SplitUser(rs.getString("id"), rs.getString("first_name"), rs.getString("last_name"), rs.getString("email"),
                rs.getString("phone"), rs.getString("avatar_url"));
    }

    private static UserShare mapShare(ResultSet rs, int row) throws SQLException {
        Timestamp paid = rs.getTimestamp("paid_at");
        return new UserShare(rs.getString("user_id"), rs.getString("user_name"), rs.getBigDecimal("share_amount"),
                rs.getBoolean("is_paid"), rs.getString("payment_method"), paid == null ? null : paid.toInstant());
    }
}
