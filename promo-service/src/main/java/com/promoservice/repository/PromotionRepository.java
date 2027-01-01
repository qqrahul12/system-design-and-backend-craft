package com.promoservice.repository;

import com.promoservice.domain.impl.DefaultPromotionDefinition;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PromotionRepository extends JpaRepository<DefaultPromotionDefinition, String> {

    List<DefaultPromotionDefinition> findByTenantIdAndActiveTrue(String tenantId);

    Optional<DefaultPromotionDefinition> findByPromotionIdAndTenantId(String promotionId, String tenantId);
}
