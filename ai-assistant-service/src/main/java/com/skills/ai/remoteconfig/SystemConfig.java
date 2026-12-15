package com.skills.ai.remoteconfig;

import java.time.Instant;

/**
 * Immutable representation of a circuit runtime system configuration.
 */
public record SystemConfig(
        String configKey,
        String configValue,
        String category,
        String dataType,
        String description,
        Instant updatedAt
) {}
