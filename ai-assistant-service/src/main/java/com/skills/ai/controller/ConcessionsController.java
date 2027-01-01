package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.concessions.ConcessionCombo;
import com.skills.ai.concessions.ConcessionItem;
import com.skills.ai.concessions.ConcessionOrder;
import com.skills.ai.concessions.ConcessionsService;
import com.skills.ai.concessions.ConcessionsService.CartLine;
import com.skills.ai.concessions.ConcessionsService.Discount;
import com.skills.ai.idempotency.IdempotentPayment;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.web.ApiException;
import com.skills.ai.web.LiveStreams;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.util.List;

@RestController
@RequestMapping("/api/v1/concessions")
@RequiredArgsConstructor
public class ConcessionsController {

    public record OrderRequest(List<CartLine> items, String deliverySeat, PaymentMethod paymentMethod, Discount discountType) {}
    public record RecommendRequest(String genre, Integer partySize) {}
    public record StatusRequest(String status) {}
    public record StockRequest(boolean inStock) {}

    private final ConcessionsService concessions;
    private final AuthService auth;

    @GetMapping("/menu")
    public List<ConcessionItem> menu() {
        return concessions.getMenu();
    }

    @PostMapping("/recommend")
    public List<ConcessionCombo> recommend(@RequestBody RecommendRequest r) {
        return concessions.recommendCombos(r.genre(), r.partySize() == null ? 2 : r.partySize());
    }

    @PostMapping("/quote")
    public ConcessionsService.Quote quote(@RequestBody OrderRequest r) {
        return concessions.quote(r.items(), r.discountType());
    }

    @IdempotentPayment
    @PostMapping("/order")
    public ResponseEntity<ConcessionOrder> order(@RequestBody OrderRequest r) {
        UserProfile buyer = auth.requireAuthenticated();
        boolean counterSale = r.paymentMethod() == PaymentMethod.CASH
                || (r.discountType() != null && r.discountType() != Discount.NONE);
        if (counterSale && !isStaff()) throw ApiException.forbidden("Cash and discounts are for staff at the counter.");
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(concessions.placeOrder(buyer, r.items(), r.deliverySeat(), r.discountType(), r.paymentMethod()));
    }

    @GetMapping("/orders")
    public List<ConcessionOrder> orders(@RequestParam(required = false) String scope) {
        UserProfile user = auth.requireAuthenticated();
        if (!"all".equals(scope)) return concessions.listOwn(user);
        requireStaff();
        return concessions.listAll();
    }

    @PostMapping("/orders/{orderId}/status")
    public ConcessionOrder updateStatus(@PathVariable String orderId, @RequestBody StatusRequest r) {
        requireStaff();
        return concessions.updateOrderStatus(orderId, r.status());
    }

    /** Staff follow every order, customers only their own. */
    @GetMapping(value = "/orders/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<ConcessionOrder>> stream() {
        UserProfile user = auth.requireAuthenticated();
        boolean staff = isStaff();
        return LiveStreams.sse("order-update", concessions.orderEvents().filter(o -> staff || user.userId().equals(o.userId())));
    }

    @PostMapping("/items")
    public ResponseEntity<ConcessionItem> createItem(@RequestBody ConcessionItem item) {
        auth.requirePermission("MANAGE_FNB_MENU");
        return ResponseEntity.status(HttpStatus.CREATED).body(concessions.saveItem(item));
    }

    @PostMapping({"/seed", "/items/batch"})
    public ResponseEntity<List<ConcessionItem>> createItems(@RequestBody List<ConcessionItem> items) {
        auth.requirePermission("MANAGE_FNB_MENU");
        return ResponseEntity.status(HttpStatus.CREATED).body(concessions.saveItems(items));
    }

    @RequestMapping(value = "/items/{id}/stock", method = {RequestMethod.PATCH, RequestMethod.POST, RequestMethod.PUT})
    public ConcessionItem toggleStock(@PathVariable String id, @RequestBody StockRequest r) {
        auth.requirePermission("MANAGE_FNB_MENU");
        return concessions.toggleStock(id, r.inStock()).orElseThrow(() -> ApiException.notFound("Item not found."));
    }

    @DeleteMapping("/items/{id}")
    public ResponseEntity<Void> deleteItem(@PathVariable String id) {
        auth.requirePermission("MANAGE_FNB_MENU");
        if (!concessions.deleteItem(id)) throw ApiException.notFound("Item not found.");
        return ResponseEntity.noContent().build();
    }

    private boolean isStaff() {
        return auth.hasPermission("DISPATCH_FNB_ORDER") || auth.hasPermission("MANAGE_FNB_MENU");
    }

    private void requireStaff() {
        if (!isStaff()) throw ApiException.forbidden("Only kitchen and counter staff can do this.");
    }
}
