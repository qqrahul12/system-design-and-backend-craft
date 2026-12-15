package com.skills.ai.remoteconfig;

import com.skills.ai.auth.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * REST Controller exposing CineMind Remote Config endpoints.
 * - Public GET /api/v1/config with Cache-Control headers for instant frontend SWR hydration.
 * - Guarded PUT /api/v1/config/{key} strictly for EXECUTIVE_ADMIN to mutate circuit settings live.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/config")
@RequiredArgsConstructor
public class RemoteConfigController {

    private final RemoteConfigService remoteConfigService;
    private final AuthService authService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllConfigs() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=60, stale-while-revalidate=300")
                .body(remoteConfigService.getAllConfigs());
    }

    @GetMapping("/details")
    public ResponseEntity<List<SystemConfig>> getDetailedConfigs() {
        authService.requireRole(AuthService.UserRole.EXECUTIVE_ADMIN);
        return ResponseEntity.ok(remoteConfigService.listAllConfigs());
    }

    @PutMapping("/{key}")
    public ResponseEntity<SystemConfig> updateConfig(
            @PathVariable("key") String key,
            @RequestBody Map<String, Object> payload
    ) {
        authService.requireRole(AuthService.UserRole.EXECUTIVE_ADMIN);
        Object rawVal = payload.get("value");
        if (rawVal == null) {
            return ResponseEntity.badRequest().build();
        }
        String stringValue = (rawVal instanceof String s) ? s : rawVal.toString();
        log.info("[Admin Remote Config] Updating config key '{}' to '{}'", key, stringValue);
        try {
            SystemConfig updated = remoteConfigService.updateConfig(key, stringValue);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }
}
