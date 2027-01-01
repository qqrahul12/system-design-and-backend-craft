package com.skills.ai.patterns.adapter;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Finds the adapter for a payment method. There is deliberately no fallback to another one. */
@Component
public class PaymentAdapterRegistry {

    private final Map<PaymentMethod, PaymentGatewayAdapter> adapters;

    public PaymentAdapterRegistry(List<PaymentGatewayAdapter> adapters) {
        this.adapters = adapters.stream().collect(Collectors.toMap(PaymentGatewayAdapter::method, Function.identity()));
    }

    public PaymentGatewayAdapter get(PaymentMethod method) {
        PaymentGatewayAdapter adapter = adapters.get(method);
        if (adapter == null) throw new IllegalStateException("No adapter for " + method);
        return adapter;
    }
}
