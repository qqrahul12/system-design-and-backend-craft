package com.skills.ai.patterns.template;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.patterns.adapter.PaymentAdapterRegistry;
import com.skills.ai.patterns.adapter.PaymentGatewayAdapter;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.util.AfterCommit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;

/**
 * Template Method: every purchase runs the same steps in one database transaction.
 * reserve -> price -> charge -> record. Any failure rolls back the reservation and a wallet
 * debit; a charge outside the database is refunded explicitly.
 */
@Slf4j
public abstract class OrderProcessingTemplate<Q, A> {

    private final PaymentAdapterRegistry payments;
    private final TransactionTemplate transaction;

    protected OrderProcessingTemplate(PaymentAdapterRegistry payments, TransactionTemplate transaction) {
        this.payments = payments;
        this.transaction = transaction;
    }

    public final A process(UserProfile buyer, Q request, PaymentMethod method) {
        return transaction.execute(status -> {
            String reference = newReference();
            reserve(buyer, reference, request);
            BigDecimal amount = price(buyer, request);
            String paymentReference = charge(buyer, reference, amount, method, describe(request));
            return record(buyer, reference, request, amount, method, paymentReference);
        });
    }

    protected abstract String newReference();

    /** Claims what is being bought. Nothing to do when stock is not limited. */
    protected void reserve(UserProfile buyer, String reference, Q request) {}

    protected abstract BigDecimal price(UserProfile buyer, Q request);

    protected abstract String describe(Q request);

    protected abstract A record(UserProfile buyer, String reference, Q request, BigDecimal amount,
                                PaymentMethod method, String paymentReference);

    private String charge(UserProfile buyer, String reference, BigDecimal amount, PaymentMethod method, String description) {
        if (amount.signum() == 0) return null;
        PaymentGatewayAdapter adapter = payments.get(method);
        String paymentReference = adapter.charge(buyer.userId(), reference, amount, description);
        if (adapter.external()) {
            AfterCommit.onRollback(() -> {
                log.warn("Order {} failed after payment; refunding {}", reference, paymentReference);
                adapter.refund(buyer.userId(), paymentReference, amount, "Order " + reference + " could not be completed");
            });
        }
        return paymentReference;
    }
}
