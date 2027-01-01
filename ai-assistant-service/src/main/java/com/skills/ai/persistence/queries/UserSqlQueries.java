package com.skills.ai.persistence.queries;

/**
 * Parameterized SQL Queries for User Profiles & RBAC Personas.
 * Follows Single Responsibility and Zero Hardcoded Values standards.
 */
public final class UserSqlQueries {

    private UserSqlQueries() {}

    /** The fixed demo accounts from V1__baseline.sql. */
    public static final String SELECT_SEEDED_USERS =
            "SELECT user_id, full_name, email, password_hash, role, role_display_name, membership_tier, " +
            "discount_rate, avatar_url, permissions_csv, is_authenticated " +
            "FROM user_profiles WHERE user_id IN " +
            "('usr-vip-001', 'usr-adm-002', 'usr-ush-003', 'usr-gst-004', 'usr-mgr-005') ORDER BY user_id";

    public static final String SELECT_USER_BY_ID =
            "SELECT user_id, full_name, email, password_hash, role, role_display_name, membership_tier, " +
            "discount_rate, avatar_url, permissions_csv, is_authenticated " +
            "FROM user_profiles WHERE user_id = ?";

    public static final String INSERT_PATRON =
            "INSERT INTO user_profiles (user_id, full_name, email, password_hash, role, role_display_name, " +
            "membership_tier, permissions_csv) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING";

    public static final String UPSERT_ADMINISTRATOR =
            "INSERT INTO user_profiles (user_id, full_name, email, password_hash, role, role_display_name, permissions_csv) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, " +
            "role = EXCLUDED.role, role_display_name = EXCLUDED.role_display_name, " +
            "permissions_csv = EXCLUDED.permissions_csv, updated_at = CURRENT_TIMESTAMP";

    public static final String SELECT_USER_BY_EMAIL =
            "SELECT user_id, full_name, email, password_hash, role, role_display_name, membership_tier, " +
            "discount_rate, avatar_url, permissions_csv, is_authenticated " +
            "FROM user_profiles WHERE LOWER(email) = LOWER(?)";

    public static final String UPSERT_USER_PROFILE =
            "INSERT INTO user_profiles (" +
            "user_id, full_name, email, password_hash, role, role_display_name, membership_tier, " +
            "discount_rate, avatar_url, permissions_csv, is_authenticated, updated_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) " +
            "ON CONFLICT (user_id) DO UPDATE SET " +
            "full_name = EXCLUDED.full_name, " +
            "email = EXCLUDED.email, " +
            "role = EXCLUDED.role, " +
            "role_display_name = EXCLUDED.role_display_name, " +
            "membership_tier = EXCLUDED.membership_tier, " +
            "discount_rate = EXCLUDED.discount_rate, " +
            "avatar_url = EXCLUDED.avatar_url, " +
            "permissions_csv = EXCLUDED.permissions_csv, " +
            "is_authenticated = EXCLUDED.is_authenticated, " +
            "updated_at = CURRENT_TIMESTAMP";
}
