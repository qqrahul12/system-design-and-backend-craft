package com.skills.model;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import java.util.stream.IntStream;

public final class ShareSplitter {

    private ShareSplitter() {}

    /** Equal shares in whole cents that add up to the amount: the first shares take the cents left over. */
    public static List<BigDecimal> split(BigDecimal amount, int parts) {
        BigInteger cents = amount.movePointRight(2).toBigIntegerExact();
        BigInteger[] shareAndRemainder = cents.divideAndRemainder(BigInteger.valueOf(parts));
        int remainder = shareAndRemainder[1].intValueExact();
        return IntStream.range(0, parts)
                .mapToObj(i -> i < remainder ? shareAndRemainder[0].add(BigInteger.ONE) : shareAndRemainder[0])
                .map(share -> new BigDecimal(share, 2))
                .toList();
    }
}
