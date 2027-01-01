package com.promoservice.web;

import com.promoservice.domain.ValidationResult;
import com.promoservice.dto.ApiResponse;
import com.promoservice.dto.CompletePromoRequest;
import com.promoservice.dto.ReservePromoRequest;
import com.promoservice.dto.ValidateCartRequest;
import com.promoservice.engine.concurrency.ReservationManager.ReservationResult;
import com.promoservice.service.PromotionService;
import org.springframework.web.bind.annotation.*;

/**
 * REST Controller providing HTTP endpoints for Promo Service.
 */
@RestController
@RequestMapping("/v1/promotions")
public class PromotionController {

    private final PromotionService promotionService;

    public PromotionController(PromotionService promotionService) {
        this.promotionService = promotionService;
    }

    /**
     * POST /v1/promotions/validate
     * Evaluates the tenant's current promotions against a cart and calculates the best discount.
     */
    @PostMapping("/validate")
    public ApiResponse<ValidationResult> validateCart(@RequestBody ValidateCartRequest request) {
        return ApiResponse.ok(promotionService.validate(TenantContext.getTenantId(), request));
    }

    /**
     * POST /v1/promotions/reserve
     * Holds one redemption during checkout (phase 1). See {@link PromotionService#reserve} on trusting the actor id.
     */
    @PostMapping("/reserve")
    public ApiResponse<ReservationResult> reservePromo(@RequestBody ReservePromoRequest request) {
        ReservationResult result = promotionService.reserve(TenantContext.getTenantId(), request);
        return result.success() ? ApiResponse.ok(result) : ApiResponse.error(result.failureReason());
    }

    /**
     * POST /v1/promotions/complete
     * Commits a redemption after payment success (phase 2).
     */
    @PostMapping("/complete")
    public ApiResponse<String> completeRedemption(@RequestBody CompletePromoRequest request) {
        return promotionService.commit(request.reservationId())
                ? ApiResponse.ok("Redemption committed for order: " + request.orderId())
                : ApiResponse.error("Reservation not found or expired");
    }

    /**
     * POST /v1/promotions/release
     * Gives the hold back if checkout is canceled.
     */
    @PostMapping("/release")
    public ApiResponse<String> releaseReservation(@RequestParam String reservationId) {
        return promotionService.release(reservationId)
                ? ApiResponse.ok("Reservation released")
                : ApiResponse.error("Reservation not found or expired");
    }
}
