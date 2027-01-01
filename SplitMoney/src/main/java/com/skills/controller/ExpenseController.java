package com.skills.controller;

import com.skills.config.SessionAuth;
import com.skills.model.ExpenseRecord;
import com.skills.request.CreateExpenseRequest;
import com.skills.service.ExpenseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/expenses")
@RequiredArgsConstructor
public class ExpenseController {

    private final ExpenseService expenseService;

    @GetMapping
    public ExpenseRecord getByExpenseId(@RequestParam String id, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return expenseService.findById(id, callerId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExpenseRecord addExpense(@RequestBody @Valid CreateExpenseRequest request, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return expenseService.addExpense(request, callerId);
    }

    @GetMapping("/groups/{groupId}")
    public List<ExpenseRecord> getByGroupId(@PathVariable String groupId, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return expenseService.findAllByGroupId(groupId, callerId);
    }
}
