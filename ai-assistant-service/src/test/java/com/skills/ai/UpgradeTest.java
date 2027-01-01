package com.skills.ai;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.testcontainers.containers.PostgreSQLContainer;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

/** Databases from before Flyway, created by the old schema.sql and full of old data, must upgrade without losing rows. */
class UpgradeTest {

    @Test
    void aDatabaseFromTheOldVersionUpgrades() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")) {
            postgres.start();
            var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
            var old = new ResourceDatabasePopulator(new ClassPathResource("old-schema.sql"));
            old.setContinueOnError(true); // as the old version ran it
            old.execute(source);
            JdbcTemplate db = new JdbcTemplate(source);
            db.update("INSERT INTO movies (id, title, price) VALUES (345, 'Old Film', 16)");
            db.update("INSERT INTO wallets VALUES ('w-odd', 'EUR', 10.005, now()), ('w-negative', 'INR', -3.2, now())");
            db.update("INSERT INTO wallet_transactions VALUES ('t1', 'no-such-wallet', 'DEBIT', 0.1, 0.30000000000000004, '', now())");
            for (String id : new String[]{"TKT-1", "TKT-2"}) { // the old version could sell one seat twice
                db.update("INSERT INTO tickets (ticket_id, movie_title, show_time, seats_csv, total_paid, status, issued_at) "
                        + "VALUES (?, 'Old Film', '7:30 PM', 'B3,B4', 48.999999, 'ISSUED', now())", id);
            }
            db.update("INSERT INTO split_shares VALUES ('s1', 'no-such-expense', 'u', 'U', 5.5, false, 'PENDING', null)");

            Flyway.configure().dataSource(source).baselineOnMigrate(true).baselineVersion("0").load().migrate();

            assertThat(db.queryForObject("SELECT COUNT(*) FROM tickets", Integer.class)).isEqualTo(2);
            assertThat(db.queryForObject("SELECT total_paid FROM tickets LIMIT 1", BigDecimal.class)).isEqualByComparingTo("49.00");
            assertThat(db.queryForObject("SELECT balance FROM wallets WHERE wallet_id = 'w-negative'", BigDecimal.class)).isEqualByComparingTo("-3.20");
            assertThat(db.queryForObject("SELECT nextval('movies_id_seq')", Long.class)).isEqualTo(346);
            assertThat(db.queryForObject("SELECT COUNT(*) FROM seats JOIN seat_tiers USING (tier)", Integer.class)).isEqualTo(180); // 6 auditoriums
            assertThat(db.queryForObject("SELECT COUNT(*) FROM auditoriums JOIN screening_formats USING (format)", Integer.class)).isEqualTo(6);
        }
    }
}
