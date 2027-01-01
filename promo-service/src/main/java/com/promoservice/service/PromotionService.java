package com.promoservice.service;

import com.promoservice.domain.PromotionDefinition;
import com.promoservice.domain.ValidationResult;
import com.promoservice.domain.impl.DefaultPromotionDefinition;
import com.promoservice.domain.impl.DefaultValidationResult;
import com.promoservice.dto.ReservePromoRequest;
import com.promoservice.dto.ValidateCartRequest;
import com.promoservice.engine.concurrency.ReservationManager;
import com.promoservice.engine.concurrency.ReservationManager.ReservationResult;
import com.promoservice.engine.stacking.StackingResolver;
import com.promoservice.repository.PromotionRepository;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class PromotionService {

    private static final String CODE_REQUIRED = "CODE_REQUIRED";
    private static final long MAX_HOLD_SECONDS = 900;

    private final PromotionRepository promotions;
    private final StackingResolver stackingResolver;
    private final ReservationManager reservations;

    public PromotionService(PromotionRepository promotions, StackingResolver stackingResolver,
                            @Qualifier("inMemoryReservationManager") ReservationManager reservations) {
        this.promotions = promotions;
        this.stackingResolver = stackingResolver;
        this.reservations = reservations;
    }

    public ValidationResult validate(String tenantId, ValidateCartRequest request) {
        Instant now = Instant.now();
        List<DefaultPromotionDefinition> effective = promotions.findByTenantIdAndActiveTrue(tenantId).stream()
                .filter(p -> p.isEffectiveAt(now))
                .toList();
        List<String> codes = request.promoCodes() == null ? List.of()
                : request.promoCodes().stream().filter(Objects::nonNull).map(String::trim).toList();
        Set<String> entered = codes.stream().map(PromotionService::normalise).collect(Collectors.toSet());
        Set<String> known = effective.stream().map(PromotionDefinition::getCode).filter(Objects::nonNull)
                .map(PromotionService::normalise).collect(Collectors.toSet());

        List<PromotionDefinition> candidates = effective.stream()
                .filter(p -> !CODE_REQUIRED.equalsIgnoreCase(p.getPromoType())
                        || (p.getCode() != null && entered.contains(normalise(p.getCode()))))
                .map(PromotionDefinition.class::cast)
                .toList();
        ValidationResult result = stackingResolver.resolve(candidates, request.toCartContext(tenantId), request.toActor());

        List<String> reasons = new ArrayList<>(result.getRejectionReasons());
        codes.stream().filter(code -> !known.contains(normalise(code))).forEach(code -> reasons.add("INVALID_PROMO_CODE: " + code));
        return new DefaultValidationResult(result.isValid(), result.getOriginalSubtotalCents(), result.getTotalDiscountCents(),
                result.getFinalPayableCents(), result.getAppliedPromotionIds(), reasons, result.getModifiedCart());
    }

    /**
     * Holds one redemption under the limits stored with the promotion.
     * <p>
     * This service has no authentication, so the actor id is whatever the caller claims. The global limit holds
     * regardless; the per-actor limit only stops callers who report their id honestly. The caller (a gateway or
     * checkout service) must authenticate the user and pass the real id for it to mean more than that. The same
     * goes for the tenant header.
     */
    public ReservationResult reserve(String tenantId, ReservePromoRequest request) {
        if (request.promoId() == null || request.actorId() == null || request.actorId().isBlank()) {
            return rejected("PROMO_ID_AND_ACTOR_ID_REQUIRED");
        }
        PromotionDefinition promotion = promotions.findByPromotionIdAndTenantId(request.promoId(), tenantId).orElse(null);
        if (promotion == null) {
            return rejected("PROMOTION_NOT_FOUND");
        }
        if (!promotion.isEffectiveAt(Instant.now())) {
            return rejected("PROMOTION_NOT_ACTIVE");
        }
        return reservations.reserve(promotion.getPromotionId(), request.actorId().trim(),
                orUnlimited(promotion.getMaxRedemptions()), orUnlimited(promotion.getMaxRedemptionsPerActor()),
                holdSeconds(request.ttlSeconds()));
    }

    public boolean commit(String reservationId) {
        return reservations.commit(reservationId);
    }

    public boolean release(String reservationId) {
        return reservations.release(reservationId);
    }

    private static long holdSeconds(Long requested) {
        return requested == null || requested <= 0 ? MAX_HOLD_SECONDS : Math.min(requested, MAX_HOLD_SECONDS);
    }

    private static int orUnlimited(Integer limit) {
        return limit == null ? Integer.MAX_VALUE : limit;
    }

    private static ReservationResult rejected(String reason) {
        return new ReservationResult(false, null, reason);
    }

    private static String normalise(String code) {
        return code.trim().toUpperCase(Locale.ROOT);
    }
}
