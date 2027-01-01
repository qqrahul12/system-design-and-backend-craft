package com.promoservice.repository.converter;

import com.fasterxml.jackson.core.type.TypeReference;
import com.promoservice.domain.ActionDefinition;
import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.List;

@Converter
public class ActionListJsonConverter implements AttributeConverter<List<ActionDefinition>, String> {

    @Override
    public String convertToDatabaseColumn(List<ActionDefinition> actions) {
        return PromotionJson.write(actions);
    }

    @Override
    public List<ActionDefinition> convertToEntityAttribute(String json) {
        return PromotionJson.read(json, new TypeReference<>() {});
    }
}
