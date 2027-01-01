package com.skills.ai.wallet;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** CineCash: a US-dollar stored balance per user with an append-only transaction log. */
public interface WalletService {

    record WalletTransaction(String txnId, String type, BigDecimal amount, BigDecimal balanceAfter,
                             String description, Instant timestamp) {}

    record WalletSummary(String walletId, String currency, String currencySymbol, BigDecimal balance,
                         int transactionCount, List<WalletTransaction> recentTransactions) {}

    WalletSummary summary(String userId);

    /** Charges the card, then adds the amount to the balance. */
    WalletTransaction topUp(String userId, BigDecimal amount);

    /** @throws com.skills.ai.web.ApiException 402 when the balance is too low */
    WalletTransaction debit(String userId, BigDecimal amount, String type, String description);

    WalletTransaction credit(String userId, BigDecimal amount, String type, String description);

    /** Locks several wallets in a fixed order, so two transfers in opposite directions cannot deadlock. */
    void lockAll(String... userIds);
}
