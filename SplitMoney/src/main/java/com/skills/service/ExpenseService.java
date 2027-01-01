package com.skills.service;

import com.skills.model.Expense;
import com.skills.model.ExpenseRecord;
import com.skills.model.Group;
import com.skills.model.User;
import com.skills.repository.ExpenseRepository;
import com.skills.repository.UserRepository;
import com.skills.request.CreateExpenseRequest;
import com.skills.util.ExpenseType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final UserRepository userRepository;
    private final GroupService groupService;

    /** Stores the expense and all of its shares, or nothing. */
    public ExpenseRecord addExpense(CreateExpenseRequest request, String callerId) {
        Group group = null;
        if (request.expenseType() == ExpenseType.GROUP) {
            if (request.groupId() == null) {
                throw badRequest("Group ID is required for group expenses");
            }
            group = groupService.requireMembership(request.groupId(), callerId);
            if (!group.hasMember(request.paidBy()) || !request.userIds().stream().allMatch(group::hasMember)) {
                throw badRequest("The payer and all users must belong to the group");
            }
        } else if (!callerId.equals(request.paidBy()) && !request.userIds().contains(callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only add expenses you take part in");
        } else if (!userRepository.existsById(request.paidBy())) {
            throw badRequest("User does not exist");
        }
        List<User> participants = request.userIds().stream()
                .map(id -> userRepository.findById(id).orElseThrow(() -> badRequest("User does not exist")))
                .toList();
        return ExpenseRecord.fromExpense(expenseRepository.save(new Expense(
                request.expenseType(), request.name(), request.amount(), request.paidBy(), group, participants)));
    }

    @Transactional(readOnly = true)
    public ExpenseRecord findById(String id, String callerId) {
        Expense expense = expenseRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found"));
        boolean allowed = expense.involves(callerId) || (expense.getGroup() != null && expense.getGroup().hasMember(callerId));
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You do not take part in this expense");
        }
        return ExpenseRecord.fromExpense(expense);
    }

    @Transactional(readOnly = true)
    public List<ExpenseRecord> findAllByGroupId(String groupId, String callerId) {
        groupService.requireMembership(groupId, callerId);
        return expenseRepository.findAllByGroupId(groupId).stream().map(ExpenseRecord::fromExpense).toList();
    }

    private static ResponseStatusException badRequest(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
