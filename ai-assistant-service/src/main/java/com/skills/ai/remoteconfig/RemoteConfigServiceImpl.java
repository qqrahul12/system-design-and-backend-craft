package com.skills.ai.remoteconfig;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Concrete implementation of the Remote Config Pattern.
 * - Single Source of Truth: PostgreSQL `system_configs` table.
 * - L2 Distributed Cache: Redis `cinemind:config:all` with 10-minute TTL.
 * - Zero Dual-Write: DB is authoritative; Redis is strictly an eviction-backed cache.
 */
@Slf4j
@Service
public class RemoteConfigServiceImpl implements RemoteConfigService {

    private static final String REDIS_CONFIG_KEY = "cinemind:config:all";
    private static final Duration CACHE_TTL = Duration.ofMinutes(10);

    private final JdbcTemplate jdbcTemplate;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    public RemoteConfigServiceImpl(
            JdbcTemplate jdbcTemplate,
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.redisTemplate = redisTemplate;
        this.objectMapper = (objectMapper != null) ? objectMapper : JsonUtils.getMapper();
    }

    private final RowMapper<SystemConfig> configRowMapper = new RowMapper<>() {
        @Override
        public SystemConfig mapRow(ResultSet rs, int rowNum) throws SQLException {
            java.sql.Timestamp ts = rs.getTimestamp("updated_at");
            Instant updatedAt = (ts != null) ? ts.toInstant() : Instant.now();
            return new SystemConfig(
                    rs.getString("config_key"),
                    rs.getString("config_value"),
                    rs.getString("category"),
                    rs.getString("data_type"),
                    rs.getString("description"),
                    updatedAt
            );
        }
    };

    @Override
    public Map<String, Object> getAllConfigs() {
        // 1. Check Redis Cache
        if (redisTemplate != null) {
            try {
                String cached = redisTemplate.opsForValue().get(REDIS_CONFIG_KEY);
                if (cached != null && !cached.isBlank()) {
                    Map<String, Object> cachedMap = objectMapper.readValue(cached, new TypeReference<Map<String, Object>>() {});
                    if (cachedMap != null && !cachedMap.isEmpty()) {
                        log.debug("[Redis Cache HIT] Retrieved system configs in <1ms");
                        return cachedMap;
                    }
                }
            } catch (Exception e) {
                log.debug("Redis config lookup skipped: {}", e.getMessage());
            }
        }

        // 2. Query PostgreSQL SSOT
        Map<String, Object> configMap = new LinkedHashMap<>();
        try {
            List<SystemConfig> configs = listAllConfigs();
            for (SystemConfig cfg : configs) {
                configMap.put(cfg.configKey(), parseTypedValue(cfg.configValue(), cfg.dataType()));
            }
        } catch (Exception e) {
            log.error("Failed to load configs from PostgreSQL SSOT: {}", e.getMessage());
            return getDefaultStaticFallbackConfigs();
        }

        // 3. Populate Redis Cache
        if (redisTemplate != null && !configMap.isEmpty()) {
            try {
                redisTemplate.opsForValue().set(
                        REDIS_CONFIG_KEY,
                        objectMapper.writeValueAsString(configMap),
                        CACHE_TTL
                );
            } catch (Exception e) {
                log.debug("Failed to cache configs in Redis: {}", e.getMessage());
            }
        }

        return configMap;
    }

    @Override
    public List<SystemConfig> listAllConfigs() {
        String sql = "SELECT config_key, config_value, category, data_type, description, updated_at " +
                     "FROM system_configs ORDER BY category, config_key";
        return jdbcTemplate.query(sql, configRowMapper);
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T getConfig(String key, T defaultValue) {
        Map<String, Object> all = getAllConfigs();
        Object val = all.get(key);
        if (val == null) {
            return defaultValue;
        }
        try {
            return (T) val;
        } catch (ClassCastException e) {
            log.warn("Config key '{}' could not be cast to requested type, returning default", key);
            return defaultValue;
        }
    }

    @Override
    public boolean getBoolean(String key, boolean defaultValue) {
        Object val = getAllConfigs().get(key);
        if (val instanceof Boolean b) return b;
        if (val instanceof String s) return Boolean.parseBoolean(s.trim());
        return defaultValue;
    }

    @Override
    public double getDouble(String key, double defaultValue) {
        Object val = getAllConfigs().get(key);
        if (val instanceof Number n) return n.doubleValue();
        if (val instanceof String s) {
            try {
                return Double.parseDouble(s.trim());
            } catch (NumberFormatException ignored) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    @Override
    @Transactional
    public SystemConfig updateConfig(String key, String value) {
        String existingSql = "SELECT config_key, config_value, category, data_type, description, updated_at " +
                             "FROM system_configs WHERE config_key = ?";
        List<SystemConfig> existing = jdbcTemplate.query(existingSql, configRowMapper, key);
        if (existing.isEmpty()) {
            throw new IllegalArgumentException("System config key not found: " + key);
        }

        validateConfigValue(existing.get(0).dataType(), value);

        String sql = "UPDATE system_configs SET config_value = ?, updated_at = CURRENT_TIMESTAMP WHERE config_key = ?";
        jdbcTemplate.update(sql, value.trim(), key);

        // Evict L2 Redis Cache immediately to maintain SSOT coherence
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(REDIS_CONFIG_KEY);
                log.info("[Redis Cache EVICT] Invalidated system configs cache for key update: {}", key);
            } catch (Exception e) {
                log.warn("Failed to evict Redis config cache: {}", e.getMessage());
            }
        }

        return jdbcTemplate.queryForObject(existingSql, configRowMapper, key);
    }

    private void validateConfigValue(String dataType, String rawValue) {
        if (rawValue == null || rawValue.isBlank()) {
            throw new IllegalArgumentException("Config value must not be blank");
        }
        String trimmed = rawValue.trim();
        if (dataType == null) return;
        switch (dataType.toUpperCase(Locale.ROOT)) {
            case "BOOLEAN" -> {
                if (!"true".equalsIgnoreCase(trimmed) && !"false".equalsIgnoreCase(trimmed)) {
                    throw new IllegalArgumentException("BOOLEAN config value must be 'true' or 'false'");
                }
            }
            case "NUMBER" -> {
                try {
                    double parsed = Double.parseDouble(trimmed);
                    if (!Double.isFinite(parsed) || parsed < 0) {
                        throw new IllegalArgumentException("NUMBER config value must be a non-negative finite number");
                    }
                } catch (NumberFormatException ex) {
                    throw new IllegalArgumentException("Invalid NUMBER config value: " + trimmed);
                }
            }
            case "JSON" -> {
                try {
                    objectMapper.readTree(trimmed);
                } catch (Exception ex) {
                    throw new IllegalArgumentException("Invalid JSON config value: " + ex.getMessage());
                }
            }
            default -> { /* STRING accepts any non-blank value */ }
        }
    }

    private Object parseTypedValue(String rawValue, String dataType) {
        if (rawValue == null) return null;
        if (dataType == null) return rawValue;

        switch (dataType.toUpperCase(Locale.ROOT)) {
            case "BOOLEAN":
                return Boolean.parseBoolean(rawValue.trim());
            case "NUMBER":
                try {
                    if (rawValue.contains(".")) {
                        return Double.parseDouble(rawValue.trim());
                    } else {
                        return Long.parseLong(rawValue.trim());
                    }
                } catch (NumberFormatException e) {
                    return Double.parseDouble(rawValue.trim());
                }
            case "JSON":
                try {
                    return objectMapper.readValue(rawValue, Object.class);
                } catch (Exception e) {
                    log.warn("Failed to parse JSON config value '{}': {}", rawValue, e.getMessage());
                    return rawValue;
                }
            case "STRING":
            default:
                return rawValue;
        }
    }

    private Map<String, Object> getDefaultStaticFallbackConfigs() {
        return Map.of(
                "features.in_seat_delivery", true,
                "features.ai_agent_swarm", true,
                "features.split_bills", true,
                "features.dynamic_pricing", true,
                "pricing.surge_multiplier", 1.15,
                "pricing.imax_uplift", 5.00,
                "wallet.presets", List.of(25, 50, 100, 200, 500),
                "concessions.tenders", List.of(10, 20, 50, 100),
                "circuit.cancellation_window_hours", 2,
                "circuit.operating_hours", "10:00 AM - 11:30 PM"
        );
    }
}
