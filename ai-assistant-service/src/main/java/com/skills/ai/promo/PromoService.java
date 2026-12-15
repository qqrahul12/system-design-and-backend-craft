package com.skills.ai.promo;

import java.util.List;

/**
 * Service abstraction for CineMind AST Promotion Evaluation & Redemption (ISP + DIP).
 */
public interface PromoService {

    List<PromoDefinition> listActivePromos();

    PromoEvaluationResult evaluate(PromoEvaluationRequest request);

    PromoEvaluationResult redeem(PromoEvaluationRequest request);

    PromoDefinition createPromo(PromoDefinition promo);
}
