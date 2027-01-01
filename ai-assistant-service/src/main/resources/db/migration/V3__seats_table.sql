-- One row per seat, so every seat exists once and always has a price tier.
-- All auditoriums share this layout.
CREATE TABLE seats (
    seat_id     VARCHAR(8)  PRIMARY KEY,
    row_label   VARCHAR(4)  NOT NULL,
    seat_number INT         NOT NULL CHECK (seat_number > 0),
    tier        VARCHAR(32) NOT NULL REFERENCES seat_tiers (tier),
    view_rank   INT         NOT NULL, -- lower is better; used to suggest seats
    UNIQUE (row_label, seat_number),
    CHECK (seat_id = row_label || seat_number)
);

INSERT INTO seats (seat_id, row_label, seat_number, tier, view_rank)
SELECT seat, LEFT(seat, 1), SUBSTRING(seat, 2)::int, tier,
       10 * POSITION(LEFT(seat, 1) IN 'CDBEA') + ABS(2 * SUBSTRING(seat, 2)::int - 7)
FROM seat_tiers, UNNEST(STRING_TO_ARRAY(seats_csv, ',')) AS seat;

ALTER TABLE seat_tiers DROP COLUMN seats_csv, ADD COLUMN short_name VARCHAR(16);
UPDATE seat_tiers SET short_name = CASE tier
    WHEN 'VIP_RECLINER' THEN 'VIP' WHEN 'PRIME_RESERVED' THEN 'Prime' WHEN 'ACCESSIBLE' THEN 'Access' WHEN 'STANDARD' THEN 'Std'
    ELSE LEFT(name, 16) END;
ALTER TABLE seat_tiers ALTER COLUMN short_name SET NOT NULL;
