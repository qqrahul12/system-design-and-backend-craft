package com.skills.ai.persistence.queries;

/** SQL for shared bills. */
public final class SplitMoneySqlQueries {

    private SplitMoneySqlQueries() {}

    private static final String USER = "SELECT id, first_name, last_name, email, phone, avatar_url FROM split_users ";

    public static final String SELECT_ALL_USERS = USER + "ORDER BY first_name, last_name LIMIT 500";

    public static final String SELECT_USER_BY_ID = USER + "WHERE id = ?";

    /** Prefers an entry with the account's own id over one that only shares its email. */
    public static final String SELECT_USER_FOR_ACCOUNT =
            USER + "WHERE id = ? OR LOWER(email) = LOWER(?) ORDER BY (id = ?) DESC LIMIT 1";

    public static final String INSERT_USER_IF_NOT_EXISTS =
            "INSERT INTO split_users (id, first_name, last_name, email, phone, avatar_url) VALUES (?, ?, ?, ?, ?, ?) " +
            "ON CONFLICT (id) DO NOTHING";

    public static final String SELECT_GROUPS_OF_USER =
            "SELECT g.id, g.name, g.description, g.created_at FROM split_groups g " +
            "JOIN split_group_members m ON m.group_id = g.id WHERE m.user_id = ? ORDER BY g.created_at DESC";

    public static final String INSERT_GROUP =
            "INSERT INTO split_groups (id, name, description, created_at) VALUES (?, ?, ?, ?)";

    public static final String INSERT_GROUP_MEMBER_IF_NOT_EXISTS =
            "INSERT INTO split_group_members (group_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING";

    public static final String SELECT_GROUP_MEMBERS =
            "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.avatar_url FROM split_users u " +
            "JOIN split_group_members m ON u.id = m.user_id WHERE m.group_id = ?";

    public static final String INSERT_EXPENSE = """
            INSERT INTO split_expenses (
                id, group_id, name, total_amount, paid_by_user_id, paid_by_user_name,
                expense_type, reference_type, reference_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    public static final String INSERT_SHARE = """
            INSERT INTO split_shares (
                id, expense_id, user_id, user_name, share_amount, is_paid, payment_method, paid_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private static final String IS_PARTICIPANT =
            "(e.paid_by_user_id = ? OR EXISTS (SELECT 1 FROM split_shares m WHERE m.expense_id = e.id AND m.user_id = ?)) ";

    public static final String SELECT_EXPENSES_OF_USER =
            "SELECT e.* FROM split_expenses e WHERE " + IS_PARTICIPANT + "ORDER BY e.created_at DESC";

    public static final String SELECT_SHARES_OF_USERS_EXPENSES =
            "SELECT s.* FROM split_shares s JOIN split_expenses e ON e.id = s.expense_id WHERE " + IS_PARTICIPANT;

    public static final String SELECT_SHARE_FOR_UPDATE =
            "SELECT * FROM split_shares WHERE expense_id = ? AND user_id = ? FOR UPDATE";

    public static final String UPDATE_SHARE_SETTLED =
            "UPDATE split_shares SET is_paid = TRUE, payment_method = ?, paid_at = ? WHERE expense_id = ? AND user_id = ?";
}
