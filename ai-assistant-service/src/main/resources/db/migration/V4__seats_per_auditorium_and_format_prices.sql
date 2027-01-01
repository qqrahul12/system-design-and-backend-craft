-- Format surcharges. Starts with exactly the prices charged until now.
CREATE TABLE screening_formats (
    format           VARCHAR(64)  PRIMARY KEY,
    price_multiplier NUMERIC(5,3) NOT NULL CHECK (price_multiplier > 0),
    follows_surge    BOOLEAN      NOT NULL DEFAULT FALSE
);
COMMENT ON COLUMN screening_formats.follows_surge IS
    'Uses the pricing.surge_multiplier setting while features.dynamic_pricing is on, and no surcharge while it is off. '
    'price_multiplier applies when that setting is missing.';
INSERT INTO screening_formats (format, price_multiplier, follows_surge)
SELECT DISTINCT format,
       CASE WHEN UPPER(format) LIKE '%IMAX%' THEN 1.15 WHEN UPPER(format) LIKE '%DOLBY%' THEN 1.05 ELSE 1 END,
       UPPER(format) LIKE '%IMAX%'
FROM auditoriums;
ALTER TABLE auditoriums ADD FOREIGN KEY (format) REFERENCES screening_formats (format);
COMMENT ON COLUMN auditoriums.surge_multiplier IS 'Not used: prices come from screening_formats.';
COMMENT ON COLUMN auditoriums.capacity IS 'Not used: the capacity is the number of rows in seats.';

-- Every auditorium gets its own copy of the layout they shared.
ALTER TABLE seats
    DROP CONSTRAINT seats_pkey,
    DROP CONSTRAINT seats_row_label_seat_number_key,
    ADD COLUMN auditorium_id VARCHAR(64) REFERENCES auditoriums (id) ON DELETE CASCADE;
INSERT INTO seats (auditorium_id, seat_id, row_label, seat_number, tier, view_rank)
SELECT a.id, s.seat_id, s.row_label, s.seat_number, s.tier, s.view_rank FROM seats s CROSS JOIN auditoriums a;
DELETE FROM seats WHERE auditorium_id IS NULL;
ALTER TABLE seats
    ADD PRIMARY KEY (auditorium_id, seat_id),
    ADD UNIQUE (auditorium_id, row_label, seat_number);
