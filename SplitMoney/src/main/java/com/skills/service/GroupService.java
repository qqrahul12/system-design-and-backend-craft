package com.skills.service;

import com.skills.model.Group;
import com.skills.model.GroupRecord;
import com.skills.model.User;
import com.skills.repository.GroupRepository;
import com.skills.repository.UserRepository;
import com.skills.request.CreateGroupRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class GroupService {

    private final GroupRepository groupRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<GroupRecord> findAll(String callerId) {
        return groupRepository.findAll().stream().map(group -> GroupRecord.forViewer(group, callerId)).toList();
    }

    @Transactional(readOnly = true)
    public GroupRecord findById(String id, String callerId) {
        return GroupRecord.forViewer(requireMembership(id, callerId), callerId);
    }

    public GroupRecord create(CreateGroupRequest request, String callerId) {
        User creator = requireUser(callerId);
        Group group = groupRepository.save(new Group(request.name(), request.description(), creator));
        group.addUser(creator);
        return GroupRecord.forViewer(group, callerId);
    }

    public GroupRecord update(String id, CreateGroupRequest request, String callerId) {
        Group group = requireCreator(id, callerId);
        group.setName(request.name());
        group.setDescription(request.description());
        return GroupRecord.forViewer(group, callerId);
    }

    public void delete(String id, String callerId) {
        Group group = requireCreator(id, callerId);
        group.removeAllUsers();
        groupRepository.delete(group);
    }

    public void joinWithCode(String code, String callerId) {
        Group group = groupRepository.findGroupByCode(code)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No group has this code"));
        group.addUser(requireUser(callerId));
    }

    Group requireMembership(String id, String callerId) {
        Group group = groupRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        if (!group.hasMember(callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }
        return group;
    }

    private Group requireCreator(String id, String callerId) {
        Group group = requireMembership(id, callerId);
        if (!group.getCreatedBy().getId().equals(callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the creator can change this group");
        }
        return group;
    }

    /** The session can outlive the account. */
    private User requireUser(String id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not logged in"));
    }
}
