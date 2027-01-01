package com.promoservice.domain.impl;

import com.promoservice.domain.ActionDefinition;
import com.promoservice.domain.ConditionNode;
import com.promoservice.domain.PromotionDefinition;
import com.promoservice.repository.converter.ActionListJsonConverter;
import com.promoservice.repository.converter.ConditionNodeJsonConverter;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.List;

/**
 * Entity implementation of PromotionDefinition interface.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "promotions")
public class DefaultPromotionDefinition implements PromotionDefinition {
    private static final int JSON_LENGTH = 65_535;

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    String promotionId;

    @Column(length = 100, nullable = false)
    String tenantId;

    @Column(length = 1000, nullable = false)
    String name;

    @Column(length = 100, nullable = false)
    String promoType;

    /** Null for promotions that need no code. */
    @Column(length = 100)
    String code;

    int priority;
    boolean isExclusive;
    String stackingGroup;

    @Convert(converter = ConditionNodeJsonConverter.class)
    @Column(length = JSON_LENGTH)
    ConditionNode conditionRoot;

    @Convert(converter = ActionListJsonConverter.class)
    @Column(length = JSON_LENGTH)
    List<ActionDefinition> actions;

    Instant startTime;
    Instant endTime;

    @Column(nullable = false)
    boolean active;

    /** Null means unlimited. */
    Integer maxRedemptions;

    /** Null means unlimited. */
    Integer maxRedemptionsPerActor;
}
