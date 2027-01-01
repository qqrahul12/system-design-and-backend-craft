package com.skills.ai.persistence.queries;

/** SQL for CineCash wallets. */
public final class WalletSqlQueries {

    private WalletSqlQueries() {}

    public static final String INSERT_WALLET =
            "INSERT INTO wallets (wallet_id, currency, balance) VALUES (?, 'USD', 0) ON CONFLICT (wallet_id) DO NOTHING";

    public static final String SELECT_BALANCE_BY_ID = "SELECT balance FROM wallets WHERE wallet_id = ?";

    public static final String SELECT_BALANCE_FOR_UPDATE = SELECT_BALANCE_BY_ID + " FOR UPDATE";

    public static final String COUNT_TRANSACTIONS = "SELECT COUNT(*) FROM wallet_transactions WHERE wallet_id = ?";

    public static final String SELECT_RECENT_TRANSACTIONS =
            "SELECT transaction_id, type, amount, balance_after, description, created_at " +
            "FROM wallet_transactions WHERE wallet_id = ? ORDER BY created_at DESC LIMIT 50";

    public static final String UPDATE_WALLET_BALANCE =
            "UPDATE wallets SET balance = ?, updated_at = ? WHERE wallet_id = ?";

    public static final String INSERT_WALLET_TRANSACTION =
            "INSERT INTO wallet_transactions (transaction_id, wallet_id, type, amount, balance_after, description, created_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?)";
}
