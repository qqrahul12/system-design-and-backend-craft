package com.skills.ai.concessions;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.patterns.adapter.PaymentMethod;
import reactor.core.publisher.Flux;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface ConcessionsService {

    /** What a customer may choose: an item and how many. Names and prices come from the menu. */
    record CartLine(String id, int quantity) {}

    enum Discount { NONE, STAFF_20, VIP_COMP }

    record Quote(BigDecimal subtotal, BigDecimal discount, BigDecimal tax, BigDecimal total) {}

    Flux<ConcessionOrder> orderEvents();

    List<ConcessionItem> getMenu();

    List<ConcessionCombo> recommendCombos(String movieGenre, int partySize);

    Quote quote(List<CartLine> cart, Discount discount);

    /** Charges and sends the order to the kitchen in one transaction. */
    ConcessionOrder placeOrder(UserProfile buyer, List<CartLine> cart, String deliverySeat, Discount discount, PaymentMethod method);

    ConcessionOrder updateOrderStatus(String orderId, String newStatus);

    List<ConcessionOrder> listOwn(UserProfile user);

    List<ConcessionOrder> listAll();

    ConcessionItem saveItem(ConcessionItem item);

    List<ConcessionItem> saveItems(List<ConcessionItem> items);

    Optional<ConcessionItem> toggleStock(String itemId, boolean inStock);

    boolean deleteItem(String itemId);
}
