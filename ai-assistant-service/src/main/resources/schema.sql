-- CineMind Relational Schema
CREATE TABLE IF NOT EXISTS cinemas (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(128) NOT NULL,
    neighborhood VARCHAR(128),
    distance VARCHAR(64),
    address VARCHAR(255),
    features TEXT[],
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO cinemas (id, name, short_name, neighborhood, distance, address, features)
VALUES
('flagship-lincoln', 'CineMind Flagship — Lincoln Square', 'Lincoln Square', 'Upper West Side', '1.8 mi', '1998 Broadway, New York, NY', ARRAY['IMAX 70mm Dual Laser', 'Dolby Atmos 128-ch', 'VIP Heated Recliners', 'Craft Dining Bar']),
('west-end-pavilion', 'CineMind West End Pavilion', 'West End', 'Hell''s Kitchen', '4.2 mi', '610 W 54th St, New York, NY', ARRAY['Dolby Cinema Reference', 'In-Seat Chef Dining', 'Artisan Cocktail Lounge']),
('uptown-arts-center', 'CineMind Uptown IMAX Arts Center', 'Uptown Arts', 'Carnegie Hill', '6.5 mi', '1220 Lexington Ave, New York, NY', ARRAY['Curated Art Repertory', 'Sommelier Wine Bar', 'Acoustic Wool Baffling'])
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS auditoriums (
    id VARCHAR(64) PRIMARY KEY,
    cinema_id VARCHAR(64) REFERENCES cinemas(id),
    name VARCHAR(255) NOT NULL,
    format VARCHAR(64) NOT NULL,
    capacity INT NOT NULL DEFAULT 30,
    surge_multiplier DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    perk TEXT,
    sound_system VARCHAR(128),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO auditoriums (id, cinema_id, name, format, capacity, surge_multiplier, perk, sound_system)
VALUES
('aud-01', 'flagship-lincoln', 'Auditorium 1 — Grand GT Laser', 'IMAX 70mm', 30, 1.15, 'Dual 4K Commercial Laser • 1.43:1 Giant Dome', '12-Channel IMAX Immersive Audio'),
('aud-02', 'west-end-pavilion', 'Auditorium 2 — Laser Studio', 'Standard 70mm', 30, 1.05, '70mm 5-perf Physical Film Optics • 2.39:1 CinemaScope', 'Dolby 7.1 Studio Surround'),
('aud-03', 'west-end-pavilion', 'Auditorium 3 — Pavilion Dolby', 'Dolby Cinema', 30, 1.10, 'Dolby Vision HDR • 128-ch Atmos Spatial Immersion', 'Dolby Atmos 128-ch Spatial'),
('aud-04', 'uptown-arts-center', 'Auditorium 4 — Intimate Studio', 'Standard Digital', 30, 1.00, 'Acoustic Wool Baffling • 7.1 Studio Surround', '7.1 Studio Reference'),
('aud-05', 'flagship-lincoln', 'Auditorium 5 — ScreenX 270°', 'ScreenX 270°', 30, 1.12, '3-Screen Panoramic Peripheral Immersion', 'Dolby Atmos Multi-Array'),
('aud-06', 'uptown-arts-center', 'Auditorium 6 — 3D Laser Dome', 'IMAX 3D Laser', 30, 1.18, 'Active Shutter 4K Laser 3D Reference', '12-Channel IMAX Spatial Audio')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS concession_items (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    calories INT NOT NULL DEFAULT 0,
    icon VARCHAR(32) NOT NULL DEFAULT '🍿',
    dietary_tags_csv VARCHAR(255),
    genre_pairings_csv VARCHAR(255),
    description TEXT,
    in_stock BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS concession_orders (
    order_id VARCHAR(64) PRIMARY KEY,
    items_json TEXT,
    delivery_seat VARCHAR(255),
    total_amount DOUBLE PRECISION,
    status VARCHAR(64),
    estimated_minutes INT,
    created_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets (
    ticket_id VARCHAR(64) PRIMARY KEY,
    movie_title VARCHAR(255),
    show_time VARCHAR(64),
    format VARCHAR(64),
    auditorium VARCHAR(255),
    seats_csv VARCHAR(255),
    total_paid DOUBLE PRECISION,
    qr_payload TEXT,
    signature VARCHAR(255),
    status VARCHAR(64),
    issued_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS movies (
    id BIGINT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    genre VARCHAR(100),
    rating DOUBLE PRECISION,
    year INT,
    release_date VARCHAR(64),
    duration VARCHAR(64),
    price DOUBLE PRECISION,
    ai_pick BOOLEAN,
    synopsis TEXT,
    suggested_seats_csv VARCHAR(255),
    poster_url TEXT,
    auditorium VARCHAR(255),
    status VARCHAR(64),
    occupancy_rate INT,
    showtimes VARCHAR(255),
    rotten_tomatoes INT,
    metacritic INT,
    imdb_rating DOUBLE PRECISION,
    critic_consensus TEXT,
    top_critic_quote TEXT,
    reviews_count INT,
    trailer_url TEXT,
    director VARCHAR(255),
    cast_members TEXT,
    age_rating VARCHAR(64)
);

-- Distributed Fintech Wallets & Immutable Double-Entry Ledger
CREATE TABLE IF NOT EXISTS wallets (
    wallet_id VARCHAR(64) PRIMARY KEY,
    currency VARCHAR(16) NOT NULL DEFAULT 'USD',
    balance DOUBLE PRECISION NOT NULL DEFAULT 0.00,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
    transaction_id VARCHAR(64) PRIMARY KEY,
    wallet_id VARCHAR(64) NOT NULL,
    type VARCHAR(32) NOT NULL,
    amount DOUBLE PRECISION NOT NULL,
    balance_after DOUBLE PRECISION NOT NULL,
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Distributed Squad & Bill Splitting Schema
-- Role-Based Access Control (RBAC) User Personas (PostgreSQL SSOT)
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id VARCHAR(64) PRIMARY KEY,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL DEFAULT '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK',
    role VARCHAR(64) NOT NULL,
    role_display_name VARCHAR(128),
    membership_tier VARCHAR(128),
    discount_rate DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    avatar_url TEXT,
    permissions_csv TEXT,
    is_authenticated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255) DEFAULT '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK';
UPDATE user_profiles SET password_hash = '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK' WHERE password_hash IS NULL;

-- Initial Database Seeding via DDL/DML Migration
INSERT INTO user_profiles (user_id, full_name, email, password_hash, role, role_display_name, membership_tier, discount_rate, avatar_url, permissions_csv, is_authenticated)
VALUES
('usr-vip-001', 'Alex Vance', 'alex.vance@cinemind.vip', '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK', 'VIP_PATRON', 'Gold Lounge VIP Member', 'CineMind Founder Gold', 0.20, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop', 'BOOK_SEATS,ORDER_FNB,VIP_RECLINER_ACCESS,HEATED_SEATS,IN_SEAT_DELIVERY,VIEW_TICKETS,AGENT_ORCHESTRATE', TRUE),
('usr-adm-002', 'Marcus Kane', 'marcus.kane@cinemind-hq.com', '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK', 'EXECUTIVE_ADMIN', 'Circuit Operations Director', 'Circuit Executive Admin', 0.0, 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop', 'VIEW_BOX_OFFICE,DYNAMIC_YIELD_SURGE,CATALOG_MUTATE,APM_TRACES,LLMOPS_TELEMETRY,RAG_INGESTION,AGENT_ORCHESTRATE,ADMIN_ACCESS,SCAN_GATE_PASS,MANAGE_RBAC,MANAGE_FNB_MENU', TRUE),
('usr-mgr-005', 'Elena Rostova', 'elena.rostova@cinemind-operations.com', '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK', 'CINEMA_MANAGER', 'Cinema Operations Manager', 'Operations Management', 0.30, 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop', 'VIEW_MOVIES,BOOK_SEATS,ORDER_FNB,VIEW_TICKETS,SCAN_GATE_PASS,DISPATCH_FNB_ORDER,MANAGE_FNB_MENU,MANAGE_THEATRE,DYNAMIC_YIELD_SURGE,VIEW_BOX_OFFICE,CATALOG_MUTATE,MANAGE_RBAC,ADMIN_ACCESS', TRUE),
('usr-ush-003', 'Sarah Jenkins', 'sarah.jenkins@cinemind-theaters.com', '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK', 'AUDITORIUM_USHER', 'Auditorium Floor Usher', 'Floor Operations Staff', 0.10, 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop', 'SCAN_GATE_PASS,OVERRIDE_TURNSTILE,DISPATCH_FNB_ORDER,WAYFINDER_GUIDE', TRUE),
('usr-gst-004', 'Jordan Lee', 'jordan.lee@example.com', '$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK', 'STANDARD_GUEST', 'Standard Patron', 'General Member', 0.0, 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop', 'BOOK_SEATS,ORDER_FNB,VIEW_TICKETS', TRUE)
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS split_users (
    id VARCHAR(64) PRIMARY KEY,
    first_name VARCHAR(128) NOT NULL,
    last_name VARCHAR(128) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(64),
    avatar_url TEXT
);

CREATE TABLE IF NOT EXISTS split_groups (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS split_group_members (
    group_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS split_expenses (
    id VARCHAR(64) PRIMARY KEY,
    group_id VARCHAR(64),
    name VARCHAR(255) NOT NULL,
    total_amount DOUBLE PRECISION NOT NULL,
    paid_by_user_id VARCHAR(64) NOT NULL,
    paid_by_user_name VARCHAR(255) NOT NULL,
    expense_type VARCHAR(64) NOT NULL,
    reference_type VARCHAR(64),
    reference_id VARCHAR(64),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS split_shares (
    id VARCHAR(64) PRIMARY KEY,
    expense_id VARCHAR(64) NOT NULL,
    user_id VARCHAR(64) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    share_amount DOUBLE PRECISION NOT NULL,
    is_paid BOOLEAN NOT NULL DEFAULT FALSE,
    payment_method VARCHAR(64) NOT NULL DEFAULT 'PENDING',
    paid_at TIMESTAMP
);

-- Multi-Turn Conversations & Swarm Agent Sessions
CREATE TABLE IF NOT EXISTS chat_sessions (
    session_id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    session_type VARCHAR(64) NOT NULL,
    last_active_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL,
    message_count INT NOT NULL DEFAULT 0,
    summary_text TEXT,
    messages_json TEXT
);

-- Remote Config Pattern: Authoritative Circuit Configuration SSOT
CREATE TABLE IF NOT EXISTS system_configs (
    config_key VARCHAR(100) PRIMARY KEY,
    config_value TEXT NOT NULL,
    category VARCHAR(50) NOT NULL,
    data_type VARCHAR(20) NOT NULL,
    description TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO system_configs (config_key, config_value, category, data_type, description)
VALUES
('features.in_seat_delivery', 'true', 'FEATURE', 'BOOLEAN', 'Enable in-seat F&B delivery to booked auditoriums'),
('features.ai_agent_swarm', 'true', 'FEATURE', 'BOOLEAN', 'Enable autonomous multi-agent swarm orchestration'),
('features.split_bills', 'true', 'FEATURE', 'BOOLEAN', 'Enable group bill splitting and CineCash auto-settlement'),
('features.dynamic_pricing', 'true', 'FEATURE', 'BOOLEAN', 'Enable dynamic peak-demand surge pricing engine'),
('pricing.surge_multiplier', '1.15', 'PRICING', 'NUMBER', 'Circuit-wide dynamic yield surge multiplier for peak demand showtimes'),
('pricing.imax_uplift', '5.00', 'PRICING', 'NUMBER', 'Base price uplift for IMAX 70mm Large Format presentations'),
('wallet.presets', '[25, 50, 100, 200, 500]', 'FINTECH', 'JSON', 'Quick-topup denomination presets for CineCash digital wallet'),
('concessions.tenders', '[10, 20, 50, 100]', 'FNB', 'JSON', 'Quick cash/card tender shortcut presets for concession registers'),
('circuit.cancellation_window_hours', '2', 'CIRCUIT', 'NUMBER', 'Grace period in hours before showtime for automated 100% ticket refunds'),
('circuit.operating_hours', '10:00 AM - 11:30 PM', 'CIRCUIT', 'STRING', 'Circuit operational showtime service window')
ON CONFLICT (config_key) DO NOTHING;

-- 11. AST Promotions & Stacking Rules Table
CREATE TABLE IF NOT EXISTS promotions (
    promo_code VARCHAR(40) PRIMARY KEY,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    rule_ast_json TEXT NOT NULL,
    action_type VARCHAR(30) NOT NULL,
    action_value DOUBLE PRECISION NOT NULL,
    stackable BOOLEAN NOT NULL DEFAULT FALSE,
    exclusive_group VARCHAR(50),
    max_global_uses INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO promotions (promo_code, title, description, rule_ast_json, action_type, action_value, stackable, exclusive_group, max_global_uses, active) VALUES
(
    'SQUAD3',
    'Squad Night 15% Off',
    '15% off when booking 3 or more seats with subtotal >= $30',
    '{"operator":"AND","children":[{"operator":"SEAT_COUNT_GTE","value":3},{"operator":"MIN_SUBTOTAL","value":30}]}',
    'PERCENT_OFF',
    15.0,
    FALSE,
    'SQUAD_BUNDLE',
    500,
    TRUE
),
(
    'IMAXVIP',
    'VIP IMAX $5 Uplift Credit',
    '$5.00 off IMAX or Dolby Cinema bookings for VIP Patrons & Executive Admins',
    '{"operator":"AND","children":[{"operator":"FORMAT_IN","value":["IMAX","DOLBY"]},{"operator":"ROLE_IN","value":["VIP_PATRON","EXECUTIVE_ADMIN"]}]}',
    'FLAT_OFF',
    5.0,
    TRUE,
    NULL,
    500,
    TRUE
),
(
    'FIRSTPASS',
    'Welcome 10% Pass Savings',
    '10% off eligible ticket bookings with subtotal >= $12',
    '{"operator":"MIN_SUBTOTAL","value":12}',
    'PERCENT_OFF',
    10.0,
    TRUE,
    NULL,
    1000,
    TRUE
)
ON CONFLICT (promo_code) DO NOTHING;

-- 12. AOP Idempotency Records Table (fintech-engine pattern)
CREATE TABLE IF NOT EXISTS idempotency_records (
    idempotency_key VARCHAR(160) PRIMARY KEY,
    request_hash VARCHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL,
    status_code INTEGER NOT NULL DEFAULT 200,
    response_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 13. Transactional Outbox Events Table (multi-tenant-notification-service SKIP LOCKED pattern)
CREATE TABLE IF NOT EXISTS outbox_events (
    event_id VARCHAR(64) PRIMARY KEY,
    aggregate_type VARCHAR(50) NOT NULL,
    aggregate_id VARCHAR(120) NOT NULL,
    event_type VARCHAR(60) NOT NULL,
    user_id VARCHAR(80) NOT NULL,
    payload_json TEXT NOT NULL,
    idempotency_key VARCHAR(160) UNIQUE NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    next_attempt_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP WITH TIME ZONE
);

-- 14. Multi-Channel User Notifications Table (RBAC user-scoped)
CREATE TABLE IF NOT EXISTS notifications (
    notification_id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(80) NOT NULL,
    channel VARCHAR(30) NOT NULL,
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    event_type VARCHAR(60) NOT NULL,
    reference_id VARCHAR(120),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

