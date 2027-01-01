package com.skills.ai.web;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** An expected failure whose message is safe to show to the caller. */
public class ApiException extends ResponseStatusException {

    private ApiException(HttpStatus status, String message) {
        super(status, message);
    }

    public static ApiException badRequest(String message) { return new ApiException(HttpStatus.BAD_REQUEST, message); }
    public static ApiException unauthorized(String message) { return new ApiException(HttpStatus.UNAUTHORIZED, message); }
    public static ApiException paymentDeclined(String message) { return new ApiException(HttpStatus.PAYMENT_REQUIRED, message); }
    public static ApiException forbidden(String message) { return new ApiException(HttpStatus.FORBIDDEN, message); }
    public static ApiException notFound(String message) { return new ApiException(HttpStatus.NOT_FOUND, message); }
    public static ApiException conflict(String message) { return new ApiException(HttpStatus.CONFLICT, message); }
    public static ApiException unavailable(String message) { return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, message); }
}
