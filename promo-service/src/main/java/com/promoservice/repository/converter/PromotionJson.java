package com.promoservice.repository.converter;

import com.fasterxml.jackson.annotation.JsonAutoDetect.Visibility;
import com.fasterxml.jackson.annotation.PropertyAccessor;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.promoservice.domain.ActionDefinition;
import com.promoservice.domain.ConditionNode;
import com.promoservice.domain.impl.DefaultActionDefinition;
import com.promoservice.domain.impl.DefaultConditionNode;

/** JSON form of the rule tree and action list, as stored in the promotions table. */
final class PromotionJson {

    private static final ObjectMapper MAPPER = new ObjectMapper()
            // Only record components are data; isLogical() and the like are derived.
            .setVisibility(PropertyAccessor.IS_GETTER, Visibility.NONE)
            .setVisibility(PropertyAccessor.GETTER, Visibility.NONE)
            .setVisibility(PropertyAccessor.FIELD, Visibility.ANY)
            .registerModule(new SimpleModule()
                    .addAbstractTypeMapping(ConditionNode.class, DefaultConditionNode.class)
                    .addAbstractTypeMapping(ActionDefinition.class, DefaultActionDefinition.class));

    private PromotionJson() {}

    static String write(Object value) {
        try {
            return value == null ? null : MAPPER.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Promotion rule cannot be stored as JSON", e);
        }
    }

    /** Fails on unreadable JSON: a rule that silently became "no conditions" would apply to every cart. */
    static <T> T read(String json, TypeReference<T> type) {
        try {
            return json == null ? null : MAPPER.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored promotion rule is not valid JSON", e);
        }
    }
}
