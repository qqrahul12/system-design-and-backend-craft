package com.skills.ai.promo;

import com.skills.ai.auth.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * Thin REST Controller exposing AST Promotion discovery, evaluation, and admin creation.
 */
@RestController
@RequestMapping("/api/v1/promos")
@RequiredArgsConstructor
public class PromoController {

    private final PromoService promoService;
    private final AuthService authService;

    @GetMapping("/active")
    public List<PromoDefinition> listActivePromos() {
        return promoService.listActivePromos();
    }

    @GetMapping
    public List<PromoDefinition> listAllPromos() {
        authService.requirePermission("ADMIN_ACCESS");
        return promoService.listAllPromos();
    }

    @PostMapping("/evaluate")
    public ResponseEntity<PromoEvaluationResult> evaluatePromos(@RequestBody PromoEvaluationRequest request) {
        String effectiveRole = (request.userRole() != null && !request.userRole().isBlank())
                ? request.userRole()
                : authService.getCurrentUser().role().name();
        PromoEvaluationRequest enriched = new PromoEvaluationRequest(
                request.movieFormat(),
                request.seatCount(),
                request.subtotal(),
                request.promoCode(),
                effectiveRole
        );
        return ResponseEntity.ok(promoService.evaluate(enriched));
    }

    @PostMapping
    public ResponseEntity<PromoDefinition> createPromo(@RequestBody PromoDefinition promo) {
        authService.requirePermission("ADMIN_ACCESS");
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(promoService.createPromo(promo));
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @PatchMapping("/{code}/toggle")
    public ResponseEntity<PromoDefinition> togglePromo(@PathVariable("code") String code) {
        authService.requirePermission("ADMIN_ACCESS");
        try {
            return ResponseEntity.ok(promoService.togglePromo(code));
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage());
        }
    }
}
