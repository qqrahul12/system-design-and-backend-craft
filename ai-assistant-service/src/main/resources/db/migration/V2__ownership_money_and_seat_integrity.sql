-- Adds owners, exact money, one-owner-per-seat and the indexes the queries need.
-- Keeps every existing row. Rows from before this migration have no owner, so only staff can see them.

-- Exact money ---------------------------------------------------------------
ALTER TABLE wallets
    ALTER COLUMN balance DROP DEFAULT,
    ALTER COLUMN balance TYPE NUMERIC(12,2) USING ROUND(balance::numeric, 2),
    ALTER COLUMN balance SET DEFAULT 0;
-- Balances were only ever added in dollars; the other labels never had a conversion behind them.
UPDATE wallets SET currency = 'USD' WHERE currency <> 'USD';
-- After the update: it would reject old wallets that are already overdrawn.
ALTER TABLE wallets ADD CONSTRAINT wallets_balance_not_negative CHECK (balance >= 0) NOT VALID;

ALTER TABLE wallet_transactions
    ALTER COLUMN amount TYPE NUMERIC(12,2) USING ROUND(amount::numeric, 2),
    ALTER COLUMN balance_after TYPE NUMERIC(12,2) USING ROUND(balance_after::numeric, 2);
ALTER TABLE tickets ALTER COLUMN total_paid TYPE NUMERIC(12,2) USING ROUND(total_paid::numeric, 2);
ALTER TABLE concession_items ALTER COLUMN price TYPE NUMERIC(12,2) USING ROUND(price::numeric, 2);
ALTER TABLE concession_orders ALTER COLUMN total_amount TYPE NUMERIC(12,2) USING ROUND(total_amount::numeric, 2);
ALTER TABLE split_expenses ALTER COLUMN total_amount TYPE NUMERIC(12,2) USING ROUND(total_amount::numeric, 2);
ALTER TABLE split_shares ALTER COLUMN share_amount TYPE NUMERIC(12,2) USING ROUND(share_amount::numeric, 2);

-- Tickets and seats ---------------------------------------------------------
ALTER TABLE tickets
    ADD COLUMN user_id VARCHAR(64),
    ADD COLUMN show_date DATE,
    ADD COLUMN cinema_id VARCHAR(64),
    ADD COLUMN payment_method VARCHAR(16),
    ADD COLUMN payment_ref VARCHAR(128),
    ADD COLUMN checked_in_at TIMESTAMPTZ,
    ADD COLUMN cancelled_at TIMESTAMPTZ;
CREATE INDEX tickets_owner_idx ON tickets (user_id, issued_at DESC);

-- One row per seat that is held or sold. The primary key is what stops a double sale.
CREATE TABLE seat_reservations (
    movie_title VARCHAR(255) NOT NULL,
    cinema_id   VARCHAR(64)  NOT NULL,
    show_date   DATE         NOT NULL,
    show_time   VARCHAR(16)  NOT NULL,
    format      VARCHAR(64)  NOT NULL,
    seat_id     VARCHAR(8)   NOT NULL,
    user_id     VARCHAR(64)  NOT NULL,
    lock_token  VARCHAR(64),
    ticket_id   VARCHAR(64),
    expires_at  TIMESTAMPTZ,
    PRIMARY KEY (movie_title, cinema_id, show_date, show_time, format, seat_id),
    CHECK ((ticket_id IS NULL) <> (expires_at IS NULL)) -- either a temporary hold or a sale
);
CREATE INDEX seat_reservations_ticket_idx ON seat_reservations (ticket_id);
CREATE INDEX seat_reservations_token_idx ON seat_reservations (lock_token);

CREATE TABLE seat_tiers (
    tier        VARCHAR(32) PRIMARY KEY,
    name        VARCHAR(128) NOT NULL,
    description TEXT NOT NULL,
    base_price  NUMERIC(12,2) NOT NULL CHECK (base_price > 0),
    seats_csv   TEXT NOT NULL
);
INSERT INTO seat_tiers (tier, name, description, base_price, seats_csv) VALUES
('VIP_RECLINER', 'VIP Heated Leather Recliner', 'Motorized reclining, heated seat, swivel food tray, Dolby Atmos acoustic focal center', 24.50, 'C3,C4,D3,D4'),
('PRIME_RESERVED', 'Prime Stadium Reserved', 'Extra legroom, luxury plush rocker, central field of view', 19.50, 'B3,B4,C2,C5,D2,D5'),
('STANDARD', 'Standard Stadium', 'Ergonomic high-back theater seat with cup holder', 16.00, 'A2,A3,A4,A5,B2,B5,C1,C6,D1,D6,B1,B6,E2,E3,E4,E5'),
('ACCESSIBLE', 'Wheelchair & Companion Bay', 'Step-free flat entrance bay with companion adjacent seating', 16.00, 'A1,A6,E1,E6');

-- Was never applied to any price.
DELETE FROM system_configs WHERE config_key = 'pricing.imax_uplift';

-- Food orders, sessions, split bills ----------------------------------------
ALTER TABLE concession_orders
    ADD COLUMN user_id VARCHAR(64),
    ADD COLUMN payment_method VARCHAR(16),
    ADD COLUMN payment_ref VARCHAR(128);
CREATE INDEX concession_orders_owner_idx ON concession_orders (user_id, created_at DESC);

ALTER TABLE chat_sessions ADD COLUMN user_id VARCHAR(64);
CREATE INDEX chat_sessions_owner_idx ON chat_sessions (user_id, last_active_at DESC);

ALTER TABLE split_shares ADD CONSTRAINT split_shares_expense_fk
    FOREIGN KEY (expense_id) REFERENCES split_expenses (id) NOT VALID;
CREATE INDEX split_shares_expense_idx ON split_shares (expense_id);
CREATE INDEX split_shares_user_idx ON split_shares (user_id);

ALTER TABLE wallet_transactions ADD CONSTRAINT wallet_transactions_wallet_fk
    FOREIGN KEY (wallet_id) REFERENCES wallets (wallet_id) NOT VALID;
CREATE INDEX wallet_transactions_wallet_idx ON wallet_transactions (wallet_id, created_at DESC);

-- Notifications and outbox --------------------------------------------------
ALTER TABLE outbox_events ADD COLUMN claimed_at TIMESTAMPTZ;
CREATE INDEX outbox_events_due_idx ON outbox_events (next_attempt_at) WHERE status IN ('PENDING', 'PROCESSING');
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

-- Knowledge base, so indexed documents survive a restart --------------------
CREATE TABLE rag_documents (
    id              VARCHAR(64) PRIMARY KEY,
    title           TEXT NOT NULL,
    content         TEXT NOT NULL,
    chunk_index     INT NOT NULL,
    total_chunks    INT NOT NULL,
    embedding_model VARCHAR(64) NOT NULL,
    embedding_json  TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Film ids used to come from a counter in memory, which two servers would both hand out.
CREATE SEQUENCE movies_id_seq;
SELECT setval('movies_id_seq', GREATEST(100, (SELECT COALESCE(MAX(id), 100) FROM movies)));
