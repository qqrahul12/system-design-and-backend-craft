package com.promoservice.repository.converter;

import com.fasterxml.jackson.core.type.TypeReference;
import com.promoservice.domain.ConditionNode;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class ConditionNodeJsonConverter implements AttributeConverter<ConditionNode, String> {

    @Override
    public String convertToDatabaseColumn(ConditionNode root) {
        return PromotionJson.write(root);
    }

    @Override
    public ConditionNode convertToEntityAttribute(String json) {
        return PromotionJson.read(json, new TypeReference<>() {});
    }
}
