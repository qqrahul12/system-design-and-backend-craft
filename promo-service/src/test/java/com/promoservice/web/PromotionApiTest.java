package com.promoservice.web;

import com.jayway.jsonpath.JsonPath;
import com.promoservice.domain.impl.DefaultActionDefinition;
import com.promoservice.domain.impl.DefaultConditionNode;
import com.promoservice.domain.impl.DefaultPromotionDefinition;
import com.promoservice.repository.PromotionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** HTTP API with promotions stored in, and read back from, the embedded H2 database. */
@SpringBootTest
@AutoConfigureMockMvc
class PromotionApiTest {

    @Autowired MockMvc mvc;
    @Autowired PromotionRepository promotions;

    private String tenant;

    @BeforeEach
    void ownTenantPerTest() {
        tenant = "tenant-" + UUID.randomUUID();
    }

    @Test
    void storedConditionsAndActionsDecideTheDiscount() throws Exception {
        save(promo("SAVE10").conditionRoot(new DefaultConditionNode("AND", null, null, List.of(
                new DefaultConditionNode("GREATER_THAN", "cart.subtotal_cents", 10000, null),
                new DefaultConditionNode("IN", "actor.tier", List.of("VIP", "GOLD"), null)))));

        validate(15000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(1500));
        validate(9000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(0));
        validate(15000, "BASIC", "").andExpect(jsonPath("$.data.totalDiscountCents").value(0));
    }

    @Test
    void codeRequiredPromotionNeedsItsCode() throws Exception {
        save(promo("SECRET").promoType("CODE_REQUIRED"));

        validate(10000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(0));
        validate(10000, "VIP", "\"secret\"").andExpect(jsonPath("$.data.totalDiscountCents").value(1000));
        validate(10000, "VIP", "\"WRONG\"")
                .andExpect(jsonPath("$.data.totalDiscountCents").value(0))
                .andExpect(jsonPath("$.data.rejectionReasons[0]").value("INVALID_PROMO_CODE: WRONG"));
    }

    @Test
    void promotionOnlyAppliesInsideItsWindow() throws Exception {
        save(promo("PAST").endTime(Instant.now().minusSeconds(60)));
        save(promo("FUTURE").startTime(Instant.now().plusSeconds(60)));
        validate(10000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(0));

        save(promo("CURRENT").startTime(Instant.now().minusSeconds(60)).endTime(Instant.now().plusSeconds(60)));
        validate(10000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(1000));
    }

    @Test
    void promotionsOfOtherTenantsAreInvisible() throws Exception {
        String id = save(promo("MINE").tenantId("someone-else"));
        validate(10000, "VIP", "").andExpect(jsonPath("$.data.totalDiscountCents").value(0));
        reserve(id, "u1", "").andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void unknownInactiveOrExpiredPromotionsCannotBeReserved() throws Exception {
        reserve("no-such-promo", "u1", "").andExpect(jsonPath("$.message").value("PROMOTION_NOT_FOUND"));
        reserve(save(promo("OFF").active(false)), "u1", "").andExpect(jsonPath("$.message").value("PROMOTION_NOT_ACTIVE"));
        reserve(save(promo("OLD").endTime(Instant.now().minusSeconds(1))), "u1", "")
                .andExpect(jsonPath("$.message").value("PROMOTION_NOT_ACTIVE"));
    }

    @Test
    void limitsComeFromTheStoredPromotionNotFromTheRequest() throws Exception {
        String id = save(promo("LIMITED").maxRedemptions(2).maxRedemptionsPerActor(1));
        String generous = ",\"maxGlobalLimit\":1000,\"maxPerActorLimit\":1000";

        reserve(id, "u1", generous).andExpect(jsonPath("$.success").value(true));
        reserve(id, "u1", generous).andExpect(jsonPath("$.message").value("USER_LIMIT_EXCEEDED"));
        reserve(id, " ", generous).andExpect(jsonPath("$.success").value(false));
        reserve(id, "u2", generous).andExpect(jsonPath("$.success").value(true));
        reserve(id, "u3", generous).andExpect(jsonPath("$.message").value("GLOBAL_LIMIT_EXHAUSTED"));
    }

    @Test
    void releasedHoldCanBeReservedAgainAndACommittedOneCannot() throws Exception {
        String id = save(promo("ONCE").maxRedemptions(1));
        String first = reservationId(reserve(id, "u1", ""));
        send("/v1/promotions/release?reservationId=" + first, "").andExpect(jsonPath("$.success").value(true));

        String second = reservationId(reserve(id, "u2", ""));
        send("/v1/promotions/complete", "{\"reservationId\":\"" + second + "\",\"orderId\":\"o1\"}")
                .andExpect(jsonPath("$.success").value(true));
        send("/v1/promotions/release?reservationId=" + second, "").andExpect(jsonPath("$.success").value(false));
        reserve(id, "u3", "").andExpect(jsonPath("$.message").value("GLOBAL_LIMIT_EXHAUSTED"));
    }

    private String save(DefaultPromotionDefinition.DefaultPromotionDefinitionBuilder promo) {
        return promotions.save(promo.build()).getPromotionId();
    }

    /** 10% off, automatic, no conditions, always active. */
    private DefaultPromotionDefinition.DefaultPromotionDefinitionBuilder promo(String code) {
        return DefaultPromotionDefinition.builder().tenantId(tenant).name(code).code(code).promoType("AUTOMATIC")
                .active(true).actions(List.of(new DefaultActionDefinition("DISCOUNT_PERCENT", 1, Map.of("percentage", 10))));
    }

    private ResultActions validate(long subtotal, String tier, String codes) throws Exception {
        return send("/v1/promotions/validate", """
                {"cartId":"c1","subtotalCents":%d,"actorId":"u1","actorAttributes":{"tier":"%s"},"promoCodes":[%s]}"""
                .formatted(subtotal, tier, codes));
    }

    private ResultActions reserve(String promoId, String actorId, String extraFields) throws Exception {
        return send("/v1/promotions/reserve", "{\"promoId\":\"" + promoId + "\",\"actorId\":\"" + actorId + "\"" + extraFields + "}");
    }

    private ResultActions send(String path, String json) throws Exception {
        return mvc.perform(post(path).header("X-Tenant-Id", tenant).contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isOk());
    }

    private static String reservationId(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.data.reservationId");
    }
}
