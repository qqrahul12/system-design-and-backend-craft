package com.skills.model;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ShareSplitterTest {

    @ParameterizedTest
    @CsvSource({"10.00, 3", "0.01, 2", "100, 7", "9.99, 1", "0.05, 4", "999999999999.99, 11"})
    void sharesAddUpAndDifferByAtMostOneCent(BigDecimal amount, int parts) {
        List<BigDecimal> shares = ShareSplitter.split(amount, parts);

        assertEquals(parts, shares.size());
        assertEquals(0, amount.compareTo(shares.stream().reduce(BigDecimal.ZERO, BigDecimal::add)));
        BigDecimal spread = shares.get(0).subtract(shares.get(parts - 1));
        assertTrue(spread.signum() >= 0 && spread.compareTo(new BigDecimal("0.01")) <= 0);
    }
}
