package com.payment.web;

import com.payment.dto.ChargeRequest;
import com.payment.dto.PaymentResponse;
import com.payment.service.ChargeService;
import com.payment.service.IdempotencyKeyReusedException;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final ChargeService chargeService;

    public PaymentController(ChargeService chargeService) {
        this.chargeService = chargeService;
    }

    /** 200 captured, 402 declined, 422 key reused for another charge, 503 retry with the same key. */
    @PostMapping("/charge")
    public ResponseEntity<PaymentResponse> charge(@RequestHeader("Idempotency-Key") String idempotencyKey,
                                                  @RequestBody @Valid ChargeRequest request) {
        if (idempotencyKey.isBlank() || idempotencyKey.length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idempotency-Key must have 1 to 255 characters");
        }
        PaymentResponse response = chargeService.charge(idempotencyKey, request);
        HttpStatus status = switch (response.status()) {
            case CAPTURED -> HttpStatus.OK;
            case DECLINED -> HttpStatus.PAYMENT_REQUIRED;
            case UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        return ResponseEntity.status(status).body(response);
    }

    @ExceptionHandler(IdempotencyKeyReusedException.class)
    ProblemDetail keyReused(IdempotencyKeyReusedException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, e.getMessage());
    }
}
