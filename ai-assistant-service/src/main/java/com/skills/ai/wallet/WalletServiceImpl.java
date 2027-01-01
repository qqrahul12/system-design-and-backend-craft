package com.skills.ai.wallet;

import com.payment.client.PaymentGatewayClient;
import com.skills.ai.util.AfterCommit;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import static com.skills.ai.persistence.queries.WalletSqlQueries.*;

/**
 * PostgreSQL is the only source of a balance. Every change locks the wallet row first
 * (SELECT ... FOR UPDATE), so concurrent payments cannot spend the same money twice.
 */
@Service
@RequiredArgsConstructor
public class WalletServiceImpl implements WalletService {

    private static final BigDecimal MAX_AMOUNT = new BigDecimal("10000");

    private final JdbcTemplate jdbc;
    private final PaymentGatewayClient cardGateway;

    @Override
    @Transactional
    public WalletSummary summary(String userId) {
        String walletId = walletId(userId);
        jdbc.update(INSERT_WALLET, walletId);
        BigDecimal balance = jdbc.queryForObject(SELECT_BALANCE_BY_ID, BigDecimal.class, walletId);
        Integer count = jdbc.queryForObject(COUNT_TRANSACTIONS, Integer.class, walletId);
        List<WalletTransaction> recent = jdbc.query(SELECT_RECENT_TRANSACTIONS, (rs, i) -> new WalletTransaction(
                rs.getString("transaction_id"), rs.getString("type"), rs.getBigDecimal("amount"),
                rs.getBigDecimal("balance_after"), rs.getString("description"),
                rs.getTimestamp("created_at").toInstant()), walletId);
        return new WalletSummary(walletId, "USD", "$", balance, count == null ? 0 : count, recent);
    }

    @Override
    @Transactional
    public WalletTransaction topUp(String userId, BigDecimal amount) {
        checkAmount(amount);
        var payment = cardGateway.processPayment("TOPUP-" + UUID.randomUUID(), amount);
        if (!payment.success()) throw ApiException.paymentDeclined("The card payment did not go through. You were not charged.");
        AfterCommit.onRollback(() -> cardGateway.refundPayment(payment.transactionId(), amount));
        return credit(userId, amount, "TOP_UP", "Wallet reload by card");
    }

    @Override
    @Transactional
    public WalletTransaction debit(String userId, BigDecimal amount, String type, String description) {
        checkAmount(amount);
        BigDecimal balance = lock(walletId(userId));
        if (balance.compareTo(amount) < 0) {
            throw ApiException.paymentDeclined("Not enough CineCash: you have $" + balance + " and need $" + amount + ".");
        }
        return apply(userId, amount, balance.subtract(amount), type, description);
    }

    @Override
    @Transactional
    public WalletTransaction credit(String userId, BigDecimal amount, String type, String description) {
        checkAmount(amount);
        return apply(userId, amount, lock(walletId(userId)).add(amount), type, description);
    }

    @Override
    @Transactional
    public void lockAll(String... userIds) {
        Arrays.stream(userIds).map(WalletServiceImpl::walletId).distinct().sorted().forEach(this::lock);
    }

    private BigDecimal lock(String walletId) {
        jdbc.update(INSERT_WALLET, walletId);
        return jdbc.queryForObject(SELECT_BALANCE_FOR_UPDATE, BigDecimal.class, walletId);
    }

    private WalletTransaction apply(String userId, BigDecimal amount, BigDecimal newBalance, String type, String description) {
        Instant now = Instant.now();
        String walletId = walletId(userId);
        String txnId = "TXN-" + UUID.randomUUID();
        jdbc.update(UPDATE_WALLET_BALANCE, newBalance, Timestamp.from(now), walletId);
        jdbc.update(INSERT_WALLET_TRANSACTION, txnId, walletId, type, amount, newBalance, description, Timestamp.from(now));
        return new WalletTransaction(txnId, type, amount, newBalance, description, now);
    }

    private static void checkAmount(BigDecimal amount) {
        if (amount == null || amount.signum() <= 0 || amount.stripTrailingZeros().scale() > 2
                || amount.compareTo(MAX_AMOUNT) > 0) {
            throw ApiException.badRequest("Enter an amount between $0.01 and $10,000.");
        }
    }

    private static String walletId(String userId) {
        return "WLT-" + userId.toUpperCase(Locale.ROOT).replace("-", "_");
    }
}
