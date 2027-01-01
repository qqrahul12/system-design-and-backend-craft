-- Starting data: cinemas in India with their seats, upcoming films and sample accounts.
-- Safe to run again: it only adds what is missing and never changes existing rows.
-- Release dates were checked on 2027-01-02 and can still move. Films without showtimes cannot be booked.
-- The cinemas and people are invented. The accounts cannot sign in until deploy/set-password.sh gives them a password.
BEGIN;

-- The website shows neighborhood and distance next to each other, so distance holds the city.
INSERT INTO cinemas (id, name, short_name, neighborhood, distance, address, features) VALUES
('hyd-gachibowli', 'CineMind Hyderabad — Gachibowli', 'Gachibowli', 'Gachibowli', 'Hyderabad', 'Gachibowli, Hyderabad, Telangana', ARRAY['IMAX Laser', 'Dolby Atmos', 'Recliners']),
('hyd-banjara-hills', 'CineMind Hyderabad — Banjara Hills', 'Banjara Hills', 'Banjara Hills', 'Hyderabad', 'Banjara Hills, Hyderabad, Telangana', ARRAY['ScreenX', 'Recliner Lounge']),
('blr-koramangala', 'CineMind Bengaluru — Koramangala', 'Koramangala', 'Koramangala', 'Bengaluru', 'Koramangala, Bengaluru, Karnataka', ARRAY['Dolby Cinema', 'Recliners']),
('bom-lower-parel', 'CineMind Mumbai — Lower Parel', 'Lower Parel', 'Lower Parel', 'Mumbai', 'Lower Parel, Mumbai, Maharashtra', ARRAY['IMAX Laser', 'Dolby Cinema', 'Recliner Lounge']),
('del-saket', 'CineMind Delhi — Saket', 'Saket', 'Saket', 'Delhi', 'Saket, New Delhi, Delhi', ARRAY['ScreenX', 'Recliner Lounge'])
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE new_rooms (id, cinema_id, name, format, perk, sound_system, layout) ON COMMIT DROP AS VALUES
('hyd-gachibowli-1', 'hyd-gachibowli', 'Screen 1 — Grand', 'IMAX 3D Laser', 'Giant screen • 80 seats', 'IMAX multi-channel', 'grand'),
('hyd-gachibowli-2', 'hyd-gachibowli', 'Screen 2 — Studio', 'Dolby Cinema', 'Dolby Vision and Atmos • 48 seats', 'Dolby Atmos', 'studio'),
('hyd-gachibowli-3', 'hyd-gachibowli', 'Screen 3 — Classic', 'Standard Digital', 'Classic hall • 40 seats', '7.1 surround', 'classic'),
('hyd-banjara-hills-1', 'hyd-banjara-hills', 'Screen 1 — Lounge', 'ScreenX 270°', 'Recliner lounge • 24 seats', 'Dolby Atmos', 'lounge'),
('hyd-banjara-hills-2', 'hyd-banjara-hills', 'Screen 2 — Classic', 'Standard Digital', 'Classic hall • 40 seats', '7.1 surround', 'classic'),
('blr-koramangala-1', 'blr-koramangala', 'Screen 1 — Studio', 'Dolby Cinema', 'Dolby Vision and Atmos • 48 seats', 'Dolby Atmos', 'studio'),
('blr-koramangala-2', 'blr-koramangala', 'Screen 2 — Classic', 'Standard Digital', 'Classic hall • 40 seats', '7.1 surround', 'classic'),
('bom-lower-parel-1', 'bom-lower-parel', 'Screen 1 — Grand', 'IMAX 3D Laser', 'Giant screen • 80 seats', 'IMAX multi-channel', 'grand'),
('bom-lower-parel-2', 'bom-lower-parel', 'Screen 2 — Studio', 'Dolby Cinema', 'Dolby Vision and Atmos • 48 seats', 'Dolby Atmos', 'studio'),
('bom-lower-parel-3', 'bom-lower-parel', 'Screen 3 — Lounge', 'ScreenX 270°', 'Recliner lounge • 24 seats', 'Dolby Atmos', 'lounge'),
('del-saket-1', 'del-saket', 'Screen 1 — Lounge', 'ScreenX 270°', 'Recliner lounge • 24 seats', 'Dolby Atmos', 'lounge'),
('del-saket-2', 'del-saket', 'Screen 2 — Classic', 'Standard Digital', 'Classic hall • 40 seats', '7.1 surround', 'classic');

-- Four layouts. Row A is the front; its end seats are step-free.
CREATE TEMP TABLE layouts (layout, row_count, seats_per_row, vip_rows, prime_rows) ON COMMIT DROP AS VALUES
('grand',   8, 10, 'FG',   'DEH'),
('studio',  6,  8, 'E',    'CDF'),
('classic', 5,  8, '',     'CD'),
('lounge',  4,  6, 'BCD',  'A');

WITH added AS (
    INSERT INTO auditoriums (id, cinema_id, name, format, perk, sound_system)
    SELECT id, cinema_id, name, format, perk, sound_system FROM new_rooms
    ON CONFLICT (id) DO NOTHING RETURNING id
)
SELECT COUNT(*) AS new_auditoriums FROM added;

INSERT INTO seats (auditorium_id, seat_id, row_label, seat_number, tier, view_rank)
SELECT r.id, label || n, label, n,
       CASE WHEN row_no = 1 AND n IN (1, seats_per_row) THEN 'ACCESSIBLE'
            WHEN POSITION(label IN vip_rows) > 0 AND n BETWEEN 2 AND seats_per_row - 1 THEN 'VIP_RECLINER'
            WHEN POSITION(label IN vip_rows || prime_rows) > 0 THEN 'PRIME_RESERVED'
            ELSE 'STANDARD' END,
       10 * ABS(row_no - CEIL(row_count * 0.7)::int) + ABS(2 * n - seats_per_row - 1)
FROM new_rooms r JOIN layouts USING (layout)
CROSS JOIN LATERAL GENERATE_SERIES(1, row_count) AS row_no
CROSS JOIN LATERAL GENERATE_SERIES(1, seats_per_row) AS n
CROSS JOIN LATERAL CHR(64 + row_no) AS label
WHERE NOT EXISTS (SELECT 1 FROM seats s WHERE s.auditorium_id = r.id);

INSERT INTO movies (id, title, genre, rating, year, release_date, duration, price, ai_pick, synopsis, suggested_seats_csv, poster_url, auditorium,
    status, occupancy_rate, showtimes, rotten_tomatoes, metacritic, imdb_rating, critic_consensus, top_critic_quote, reviews_count, trailer_url,
    director, cast_members, age_rating)
SELECT NEXTVAL('movies_id_seq'), title, genre, 0, 2027, release_date, duration, 16, FALSE, synopsis, '', '', 'Cinema',
    'UPCOMING', 0, showtimes, 0, 0, 0, '', '', 0, '', director, cast_members, 'Not rated yet'
FROM (SELECT * FROM (VALUES
('Golmaal 5', 'Comedy', '2027-01-08', '2h 40m', 'Rohit Shetty', 'Ajay Devgn, Akshay Kumar, Arshad Warsi, Tusshar Kapoor', 'Hindi action comedy. The fifth film in the Golmaal series.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Kaaka', 'Action', '2027-01-13', 'Length to be announced', 'Bobby Kolli', 'Chiranjeevi, Anaswara Rajan, Nivetha Thomas, Anurag Kashyap', 'Telugu action thriller starring Chiranjeevi, opening for Sankranti.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('The Beekeeper 2', 'Action', '2027-01-15', '1h 57m', 'Timo Tjahjanto', 'Jason Statham, Pom Klementieff, Emmy Raver-Lampman, Jeremy Irons', 'Adam Clay is hunted after he tries to protect the US President from Beekeepers who have gone rogue. Date shown is the US and UK release.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Love & War', 'Romance', '2027-01-21', 'Length to be announced', 'Sanjay Leela Bhansali', 'Ranbir Kapoor, Alia Bhatt, Vicky Kaushal', 'Two air force pilots who are close friends fall for the same woman, a cabaret dancer in Calcutta, as a dangerous mission approaches. In Hindi.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Shri Ram Janmabhoomi', 'Drama', '2027-01-22', 'Length to be announced', 'Kamakhya Narayan Singh', 'Anupam Kher, Ritwik Bhowmik, Amruta Khanvilkar, Sharad Kelkar', 'Hindi drama.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Janaadesh: The Broken Verdict', 'Drama', '2027-01-29', 'Length to be announced', 'Prakash Jha', 'Ishwak Singh, Shekhar Suman, Rahul Bose, Tusshar Kapoor', 'Hindi political drama.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Ice Age: Boiling Point', 'Animation', '2027-02-05', 'Length to be announced', 'John C. Donkin', 'Ray Romano, John Leguizamo, Denis Leary, Simon Pegg, Queen Latifah', 'The herd explores unknown parts of the Lost World and protects an egg from rival predators. Date shown is the US release.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('The Thomas Crown Affair', 'Action', '2027-03-05', '2h 11m', 'Michael B. Jordan', 'Michael B. Jordan, Adria Arjona, Kenneth Branagh, Lily Gladstone', 'A billionaire steals a painting, and the insurance investigator on his trail falls for him. Date shown is the US release.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Gatto', 'Animation', '2027-03-05', 'Length to be announced', 'Enrico Casarosa', 'Mark Ruffalo, Laurence Fishburne, John Turturro, Jason Schwartzman', 'Nero, a black cat in Venice, begins to wonder whether he is living the right life. Date shown is the US release.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('Sonic the Hedgehog 4', 'Action', '2027-03-19', 'Length to be announced', 'Jeff Fowler', 'Ben Schwartz, Jim Carrey, Keanu Reeves, Idris Elba, Kristen Bell', 'Sonic and his friends travel through time to stop Robotnik and Metal Sonic from rewriting history. Date shown is the US release.', '10:30 AM, 2:00 PM, 6:30 PM, 9:45 PM'),
('The Legend of Zelda', 'Epic', '2027-04-30', 'Length to be announced', 'Wes Ball', 'Bo Bragason, Benjamin Evan Ainsworth, Uli Latukefu, Dichen Lachman', 'Live-action fantasy adventure based on the video games. Date shown is the US release.', ''),
('Star Wars: Starfighter', 'Sci-Fi', '2027-05-28', 'Length to be announced', 'Shawn Levy', 'Ryan Gosling, Matt Smith, Mia Goth, Aaron Pierre, Amy Adams', 'A rogue pilot joins a teenager on a risky mission to rescue the boys mother. Date shown is the US release.', ''),
('Spider-Man: Beyond the Spider-Verse', 'Animation', '2027-06-18', 'Length to be announced', 'Bob Persichetti, Justin K. Thompson', 'Shameik Moore, Hailee Steinfeld, Oscar Isaac, Brian Tyree Henry', 'Miles Morales, stranded in another universe, fights to save his family from the Spot. Date shown is the US release.', ''),
('Shrek 5', 'Animation', '2027-06-30', 'Length to be announced', 'Walt Dohrn, Conrad Vernon', 'Mike Myers, Eddie Murphy, Cameron Diaz, Zendaya', 'Shrek, Fiona and Donkey return for a new adventure with the grown-up triplets. Date shown is the US release.', '')
) AS film (title, genre, release_date, duration, director, cast_members, synopsis, showtimes)
WHERE NOT EXISTS (SELECT 1 FROM movies m WHERE LOWER(m.title) = LOWER(film.title))
ORDER BY release_date, title) AS film; -- the website lists films by id

INSERT INTO user_profiles (user_id, full_name, email, password_hash, role, role_display_name, membership_tier, discount_rate, avatar_url, permissions_csv) VALUES
('usr-priya-sharma', 'Priya Sharma', 'priya.sharma@example.com', '', 'STANDARD_GUEST', 'Standard Patron', 'General Member', 0, '', 'BOOK_SEATS,ORDER_FNB,VIEW_TICKETS'),
('usr-arjun-reddy', 'Arjun Reddy', 'arjun.reddy@example.com', '', 'STANDARD_GUEST', 'Standard Patron', 'General Member', 0, '', 'BOOK_SEATS,ORDER_FNB,VIEW_TICKETS'),
('usr-meera-iyer', 'Meera Iyer', 'meera.iyer@example.com', '', 'VIP_PATRON', 'VIP Member', 'CineMind Gold', 0.2, '', 'BOOK_SEATS,ORDER_FNB,VIP_RECLINER_ACCESS,HEATED_SEATS,IN_SEAT_DELIVERY,VIEW_TICKETS,AGENT_ORCHESTRATE'),
('usr-sana-khan', 'Sana Khan', 'sana.khan@example.com', '', 'AUDITORIUM_USHER', 'Usher', 'Floor Staff', 0.1, '', 'SCAN_GATE_PASS,OVERRIDE_TURNSTILE,DISPATCH_FNB_ORDER,WAYFINDER_GUIDE'),
('usr-ravi-kumar', 'Ravi Kumar', 'ravi.kumar@example.com', '', 'CINEMA_MANAGER', 'Cinema Manager', 'Operations', 0, '', 'VIEW_MOVIES,BOOK_SEATS,ORDER_FNB,VIEW_TICKETS,SCAN_GATE_PASS,DISPATCH_FNB_ORDER,MANAGE_FNB_MENU,MANAGE_THEATRE,DYNAMIC_YIELD_SURGE,VIEW_BOX_OFFICE,CATALOG_MUTATE,MANAGE_RBAC,ADMIN_ACCESS')
ON CONFLICT DO NOTHING;
COMMIT;
