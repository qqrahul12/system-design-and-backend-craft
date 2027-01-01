package com.skills.ai.split;

import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.patterns.adapter.PaymentMethod;

import java.math.BigDecimal;
import java.util.List;

/** Shared bills. Every method acts for the given signed-in user, who sees only bills they take part in. */
public interface SplitMoneyService {

    /** People a bill can be split with, including the caller. Contact details of others are left out. */
    List<SplitUser> listUsers(UserProfile caller);

    List<SplitGroup> listGroups(UserProfile caller);

    SplitGroup createGroup(UserProfile caller, String name, String description, List<String> memberIds);

    /** The caller is always the payer. Shares add up to the total to the cent. */
    SplitExpense splitBill(UserProfile caller, String name, BigDecimal total, List<String> memberIds,
                           String referenceType, String referenceId);

    List<SplitExpense> listExpenses(UserProfile caller);

    /** Charges the caller for their own share and credits the payer's wallet. */
    UserShare settle(UserProfile caller, String expenseId, PaymentMethod method);

    SplitBalanceSummary balances(UserProfile caller);
}
