package com.skills.controller;

import com.skills.config.SessionAuth;
import com.skills.model.GroupRecord;
import com.skills.request.CreateGroupRequest;
import com.skills.request.JoinGroupRequest;
import com.skills.service.GroupService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/groups")
@RequiredArgsConstructor
public class GroupController {

    private final GroupService groupService;

    /** All groups; those the caller is not in come without members and join code. */
    @GetMapping
    public List<GroupRecord> findAll(@SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return groupService.findAll(callerId);
    }

    @GetMapping("/{id}")
    public GroupRecord findById(@PathVariable String id, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return groupService.findById(id, callerId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public GroupRecord create(@RequestBody @Valid CreateGroupRequest request, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return groupService.create(request, callerId);
    }

    @PutMapping("/{id}")
    public GroupRecord update(@PathVariable String id, @RequestBody @Valid CreateGroupRequest request,
                              @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return groupService.update(id, request, callerId);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String id, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        groupService.delete(id, callerId);
    }

    @PutMapping("/joinGroup")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void joinGroup(@RequestBody @Valid JoinGroupRequest request, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        groupService.joinWithCode(request.groupCode(), callerId);
    }
}
