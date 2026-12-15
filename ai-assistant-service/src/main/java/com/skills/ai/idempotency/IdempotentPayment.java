package com.skills.ai.idempotency;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Cross-cutting AOP marker (adapted from fintech-engine) enforcing HTTP Idempotency-Key
 * deduplication across financial and ticketing mutations.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface IdempotentPayment {
}
