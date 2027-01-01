package com.skills.ai.promo;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Locale;

/**
 * PostgreSQL SSOT implementation of PromoService.
 * Uses parameterized JdbcTemplate queries and atomic SQL conditional updates for redemption concurrency.
 */
@Slf4j
@Service
public class PromoServiceImpl implements PromoService {

    private final JdbcTemplate jdbcTemplate;
    private final PromoStackingResolver stackingResolver;
    private final ObjectMapper objectMapper;

    public PromoServiceImpl(
            JdbcTemplate jdbcTemplate,
            PromoStackingResolver stackingResolver,
            @Autowired(required = false) ObjectMapper objectMapper
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.stackingResolver = stackingResolver;
        this.objectMapper = objectMapper != null ? objectMapper : JsonUtils.getMapper();
    }

    private final RowMapper<PromoDefinition> rowMapper = new RowMapper<>() {
        @Override
        public PromoDefinition mapRow(ResultSet rs, int rowNum) throws SQLException {
            Timestamp ts = rs.getTimestamp("created_at");
            Integer maxUses = rs.getObject("max_global_uses") != null ? rs.getInt("max_global_uses") : null;
            return new PromoDefinition(
                    rs.getString("promo_code"),
                    rs.getString("title"),
                    rs.getString("description"),
                    rs.getString("rule_ast_json"),
                    rs.getString("action_type"),
                    rs.getDouble("action_value"),
                    rs.getBoolean("stackable"),
                    rs.getString("exclusive_group"),
                    maxUses,
                    rs.getInt("used_count"),
                    rs.getBoolean("active"),
                    ts != null ? ts.toInstant() : Instant.now()
            );
        }
    };

    @Override
    public List<PromoDefinition> listActivePromos() {
        String sql = "SELECT promo_code, title, description, rule_ast_json, action_type, action_value, " +
                     "stackable, exclusive_group, max_global_uses, used_count, active, created_at " +
                     "FROM promotions WHERE active = TRUE ORDER BY promo_code";
        return jdbcTemplate.query(sql, rowMapper);
    }

    @Override
    public List<PromoDefinition> listAllPromos() {
        String sql = "SELECT promo_code, title, description, rule_ast_json, action_type, action_value, " +
                     "stackable, exclusive_group, max_global_uses, used_count, active, created_at " +
                     "FROM promotions ORDER BY promo_code";
        return jdbcTemplate.query(sql, rowMapper);
    }

    @Override
    public PromoEvaluationResult evaluate(PromoEvaluationRequest request) {
        List<PromoDefinition> candidates = fetchCandidates(request.promoCode());
        return stackingResolver.resolve(candidates, request);
    }

    @Override
    @Transactional
    public PromoEvaluationResult redeem(PromoEvaluationRequest request) {
        PromoEvaluationResult result = evaluate(request);
        if (!result.valid() || result.appliedPromos().isEmpty()) {
            return result;
        }
        String updateSql = "UPDATE promotions SET used_count = used_count + 1 " +
                           "WHERE promo_code = ? AND active = TRUE " +
                           "AND (max_global_uses IS NULL OR used_count < max_global_uses)";
        for (String code : result.appliedPromos()) {
            int updated = jdbcTemplate.update(updateSql, code);
            if (updated == 0) {
                throw ApiException.conflict("Promo code " + code + " has just been used up.");
            }
        }
        log.info("[PromoService] Redeemed promos={} discount=${}", result.appliedPromos(), result.discountAmount());
        return result;
    }

    @Override
    @Transactional
    public PromoDefinition createPromo(PromoDefinition promo) {
        if (promo.promoCode() == null || promo.promoCode().isBlank()) {
            throw new IllegalArgumentException("promoCode is required");
        }
        String code = promo.promoCode().trim().toUpperCase(Locale.ROOT);
        validateAstJson(promo.ruleAstJson());

        String insertSql = "INSERT INTO promotions " +
                           "(promo_code, title, description, rule_ast_json, action_type, action_value, stackable, exclusive_group, max_global_uses, active) " +
                           "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        jdbcTemplate.update(
                insertSql,
                code,
                promo.title(),
                promo.description(),
                promo.ruleAstJson(),
                promo.actionType().toUpperCase(Locale.ROOT),
                promo.actionValue(),
                promo.stackable(),
                promo.exclusiveGroup(),
                promo.maxGlobalUses(),
                promo.active()
        );

        String selectSql = "SELECT promo_code, title, description, rule_ast_json, action_type, action_value, " +
                           "stackable, exclusive_group, max_global_uses, used_count, active, created_at " +
                           "FROM promotions WHERE promo_code = ?";
        return jdbcTemplate.queryForObject(selectSql, rowMapper, code);
    }

    @Override
    @Transactional
    public PromoDefinition togglePromo(String promoCode) {
        String code = promoCode != null ? promoCode.trim().toUpperCase(Locale.ROOT) : "";
        int updated = jdbcTemplate.update(
                "UPDATE promotions SET active = NOT active WHERE promo_code = ?",
                code
        );
        if (updated == 0) {
            throw new IllegalArgumentException("Promo code not found: " + code);
        }
        String selectSql = "SELECT promo_code, title, description, rule_ast_json, action_type, action_value, " +
                           "stackable, exclusive_group, max_global_uses, used_count, active, created_at " +
                           "FROM promotions WHERE promo_code = ?";
        return jdbcTemplate.queryForObject(selectSql, rowMapper, code);
    }

    private List<PromoDefinition> fetchCandidates(String promoCode) {
        if (promoCode != null && !promoCode.isBlank()) {
            String normalized = promoCode.trim().toUpperCase(Locale.ROOT);
            String sql = "SELECT promo_code, title, description, rule_ast_json, action_type, action_value, " +
                         "stackable, exclusive_group, max_global_uses, used_count, active, created_at " +
                         "FROM promotions WHERE active = TRUE AND (promo_code = ? OR stackable = TRUE) ORDER BY promo_code";
            return jdbcTemplate.query(sql, rowMapper, normalized);
        }
        return listActivePromos();
    }

    private void validateAstJson(String astJson) {
        if (astJson == null || astJson.isBlank()) {
            throw new IllegalArgumentException("ruleAstJson is required");
        }
        try {
            objectMapper.readValue(astJson, PromoAstNode.class);
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid ruleAstJson: " + e.getMessage());
        }
    }
}
