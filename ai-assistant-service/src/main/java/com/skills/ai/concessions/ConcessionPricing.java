package com.skills.ai.concessions;

import com.skills.ai.concessions.ConcessionsService.CartLine;
import com.skills.ai.concessions.ConcessionsService.Discount;
import com.skills.ai.concessions.ConcessionsService.Quote;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Turns a cart into priced lines and totals, reading prices and stock from the database, never a cache. */
@Component
@RequiredArgsConstructor
class ConcessionPricing {

    private static final BigDecimal TAX_RATE = new BigDecimal("0.08");
    private static final int MAX_QUANTITY = 50;

    private final JdbcTemplate jdbc;

    List<ConcessionOrder.Line> resolve(List<CartLine> cart) {
        if (cart == null || cart.isEmpty()) throw ApiException.badRequest("Your order is empty.");
        List<ConcessionOrder.Line> lines = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (CartLine line : cart) {
            if (line == null || line.id() == null || line.quantity() < 1 || line.quantity() > MAX_QUANTITY) {
                throw ApiException.badRequest("Each item needs an id and a quantity from 1 to " + MAX_QUANTITY + ".");
            }
            if (!seen.add(line.id())) throw ApiException.badRequest("An item is listed twice.");
            List<Map<String, Object>> found = jdbc.queryForList(
                    "SELECT name, price, in_stock FROM concession_items WHERE id = ?", line.id());
            if (found.isEmpty()) throw ApiException.notFound("This item is not on the menu.");
            Map<String, Object> item = found.get(0);
            if (!Boolean.TRUE.equals(item.get("in_stock"))) throw ApiException.conflict(item.get("name") + " is sold out.");
            lines.add(new ConcessionOrder.Line(line.id(), (String) item.get("name"), line.quantity(), (BigDecimal) item.get("price")));
        }
        return lines;
    }

    Quote quote(List<ConcessionOrder.Line> lines, Discount discount) {
        BigDecimal subtotal = lines.stream().map(l -> l.price().multiply(BigDecimal.valueOf(l.quantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add).setScale(2, RoundingMode.HALF_UP);
        BigDecimal off = switch (discount == null ? Discount.NONE : discount) {
            case NONE -> BigDecimal.ZERO.setScale(2);
            case STAFF_20 -> subtotal.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);
            case VIP_COMP -> subtotal;
        };
        BigDecimal tax = subtotal.subtract(off).multiply(TAX_RATE).setScale(2, RoundingMode.HALF_UP);
        return new Quote(subtotal, off, tax, subtotal.subtract(off).add(tax));
    }
}
