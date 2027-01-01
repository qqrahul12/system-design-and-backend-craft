package com.skills.ai.patterns.adapter;

import com.skills.ai.wallet.WalletService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/** CineCash. Joins the caller's transaction, so a failed order also undoes the debit. */
@Component
@RequiredArgsConstructor
public class FintechWalletPaymentAdapter implements PaymentGatewayAdapter {

    private final WalletService wallets;

    @Override
    public PaymentMethod method() {
        return PaymentMethod.WALLET;
    }

    @Override
    public String charge(String userId, String orderReference, BigDecimal amount, String description) {
        return wallets.debit(userId, amount, "PURCHASE", description).txnId();
    }

    @Override
    public void refund(String userId, String paymentReference, BigDecimal amount, String reason) {
        wallets.credit(userId, amount, "REFUND", reason);
    }

    @Override
    public boolean external() {
        return false;
    }
}
