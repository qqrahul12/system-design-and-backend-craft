package com.skills.ai.idempotency;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.auth.AuthService;
import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

/**
 * AOP Aspect implementing @IdempotentPayment via PostgreSQL SSOT `idempotency_records`.
 * Preserves 100% backward compatibility when `Idempotency-Key` header is omitted.
 */
@Slf4j
@Aspect
@Component
public class IdempotentPaymentAspect {

    private final JdbcTemplate jdbcTemplate;
    private final AuthService authService;
    private final ObjectMapper objectMapper;

    public IdempotentPaymentAspect(
            JdbcTemplate jdbcTemplate,
            AuthService authService,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.authService = authService;
        this.objectMapper = objectMapper != null ? objectMapper : JsonUtils.getMapper();
    }

    @Around("@annotation(com.skills.ai.idempotency.IdempotentPayment)")
    public Object enforceIdempotency(ProceedingJoinPoint pjp) throws Throwable {
        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attrs == null) {
            return pjp.proceed();
        }
        HttpServletRequest req = attrs.getRequest();
        String rawKey = req.getHeader("Idempotency-Key");
        if (rawKey == null || rawKey.isBlank() || rawKey.length() > 80) {
            throw ApiException.badRequest("An Idempotency-Key header of up to 80 characters is required.");
        }

        String userId = authService.requireAuthenticated().userId();
        String scopedKey = userId + ":" + req.getMethod() + ":" + req.getRequestURI() + ":" + rawKey.trim();
        String requestHash = hashArgs(pjp.getArgs());

        String insertSql = "INSERT INTO idempotency_records (idempotency_key, request_hash, status, status_code) " +
                           "VALUES (?, ?, 'IN_PROGRESS', 200) ON CONFLICT (idempotency_key) DO NOTHING";
        int claimed = jdbcTemplate.update(insertSql, scopedKey, requestHash);

        if (claimed == 0) {
            String selectSql = "SELECT request_hash, status, status_code, response_json FROM idempotency_records WHERE idempotency_key = ?";
            List<Map<String, Object>> rows = jdbcTemplate.queryForList(selectSql, scopedKey);
            if (!rows.isEmpty()) {
                Map<String, Object> existing = rows.get(0);
                String existingHash = String.valueOf(existing.get("request_hash"));
                String status = String.valueOf(existing.get("status"));
                if (!existingHash.equals(requestHash)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Idempotency-Key reused with mismatched payload");
                }
                if ("IN_PROGRESS".equalsIgnoreCase(status)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Duplicate request currently in progress");
                }
                int statusCode = ((Number) existing.get("status_code")).intValue();
                String responseJson = (String) existing.get("response_json");
                Class<?> returnType = ((MethodSignature) pjp.getSignature()).getReturnType();
                log.info("[IdempotentPayment] Replay HIT for key={} uri={}", rawKey.trim(), req.getRequestURI());
                return reconstructReturn(returnType, statusCode, responseJson);
            }
        }

        Object result;
        try {
            result = pjp.proceed();
        } catch (Throwable failure) {
            // The work was rolled back, so the same key may be tried again.
            jdbcTemplate.update("DELETE FROM idempotency_records WHERE idempotency_key = ?", scopedKey);
            throw failure;
        }
        // From here the payment has happened. Keep the key claimed even if saving the reply fails:
        // a retry must never charge again.
        int statusCode = result instanceof ResponseEntity<?> r ? r.getStatusCode().value() : 200;
        Object body = result instanceof ResponseEntity<?> r ? r.getBody() : result;
        try {
            jdbcTemplate.update("UPDATE idempotency_records SET status = 'COMPLETED', status_code = ?, response_json = ? "
                    + "WHERE idempotency_key = ?", statusCode, objectMapper.writeValueAsString(body), scopedKey);
        } catch (Exception e) {
            log.error("Payment done, but its reply could not be stored for replay", e);
        }
        return result;
    }

    private Object reconstructReturn(Class<?> returnType, int statusCode, String responseJson) throws Exception {
        if (ResponseEntity.class.isAssignableFrom(returnType)) {
            Object parsed = responseJson != null ? objectMapper.readValue(responseJson, Object.class) : null;
            return ResponseEntity.status(statusCode).body(parsed);
        }
        return responseJson != null ? objectMapper.readValue(responseJson, returnType) : null;
    }

    private String hashArgs(Object[] args) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(objectMapper.writeValueAsString(args).getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(digest);
    }
}
