package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.idempotency.IdempotentPayment;
import com.skills.ai.wallet.WalletService;
import com.skills.ai.wallet.WalletService.WalletSummary;
import com.skills.ai.wallet.WalletService.WalletTransaction;
import com.skills.ai.web.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;

/** The signed-in user's CineCash wallet, and goodwill credit issued by managers. */
@RestController
@RequestMapping("/api/v1/wallet")
@RequiredArgsConstructor
public class WalletController {

    public record TopUpRequest(@NotNull BigDecimal amount) {}
    public record PayRequest(@NotNull BigDecimal amount, @NotBlank @Size(max = 255) String description) {}
    public record CompRequest(@NotBlank String recipientEmail, @NotNull BigDecimal amount,
                              @NotBlank @Size(max = 255) String reason) {}
    public record CurrencyRequest(@NotBlank String currency) {}

    private final WalletService wallets;
    private final AuthService auth;

    @GetMapping
    public WalletSummary summary() {
        return wallets.summary(auth.requireAuthenticated().userId());
    }

    @IdempotentPayment
    @PostMapping("/topup")
    public WalletTransaction topUp(@Valid @RequestBody TopUpRequest request) {
        return wallets.topUp(auth.requireAuthenticated().userId(), request.amount());
    }

    @IdempotentPayment
    @PostMapping("/pay")
    public WalletTransaction pay(@Valid @RequestBody PayRequest request) {
        return wallets.debit(auth.requireAuthenticated().userId(), request.amount(), "PURCHASE", request.description());
    }

    @IdempotentPayment
    @PostMapping("/comp")
    public WalletTransaction comp(@Valid @RequestBody CompRequest request) {
        UserProfile manager = auth.requirePermission("MANAGE_THEATRE");
        UserProfile customer = auth.findProfileByEmail(request.recipientEmail());
        if (customer == null) throw ApiException.notFound("No customer has that email address.");
        if (customer.userId().equals(manager.userId())) throw ApiException.forbidden("You cannot credit your own wallet.");
        return wallets.credit(customer.userId(), request.amount(), "GOODWILL", request.reason() + " (by " + manager.userId() + ")");
    }

    /** Prices are in dollars and no conversion exists, so a balance cannot be relabelled as another currency. */
    @PostMapping("/currency")
    public WalletSummary currency(@Valid @RequestBody CurrencyRequest request) {
        if (!"USD".equalsIgnoreCase(request.currency().trim())) {
            throw ApiException.conflict("CineCash is held in US dollars only.");
        }
        return summary();
    }
}
