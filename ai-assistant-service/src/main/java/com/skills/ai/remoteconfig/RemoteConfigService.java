package com.skills.ai.remoteconfig;

import java.util.List;
import java.util.Map;

/**
 * Service abstraction for CineMind's Remote Config runtime bridge.
 * Adheres to SOLID:
 * - ISP: Lean interface defining typed read and transactional update contracts.
 * - DIP: Controllers and consumers depend on this interface, not concrete storage.
 */
public interface RemoteConfigService {

    /**
     * Returns all resolved config entries as a key-value dictionary with typed values
     * (booleans, numbers, arrays/JSON, strings). Sourced from Redis cache with PostgreSQL fallback.
     */
    Map<String, Object> getAllConfigs();

    /**
     * Returns detailed list of all system configs for administrative inspection.
     */
    List<SystemConfig> listAllConfigs();

    /**
     * Resolves a single typed config value by key, or returns defaultValue if not present.
     */
    <T> T getConfig(String key, T defaultValue);

    /**
     * Resolves a boolean feature flag safely from Remote Config.
     */
    boolean getBoolean(String key, boolean defaultValue);

    /**
     * Resolves a numeric parameter safely from Remote Config.
     */
    double getDouble(String key, double defaultValue);

    /**
     * Updates a config entry. Mutates PostgreSQL and invalidates Redis cache.
     */
    SystemConfig updateConfig(String key, String value);
}
