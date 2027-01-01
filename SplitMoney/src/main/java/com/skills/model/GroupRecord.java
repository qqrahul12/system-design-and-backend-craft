package com.skills.model;

import java.util.List;

public record GroupRecord(
        String id,
        String name,
        String description,
        String createdBy,
        String createdAt,
        List<UserInfo> users,
        String groupCode,
        boolean isMember
) {
    public record UserInfo(String id, String firstName, String lastName, String email) {}

    /** What the given user may see: the members and the join code are only for members. */
    public static GroupRecord forViewer(Group group, String viewerId) {
        if (!group.hasMember(viewerId)) {
            return new GroupRecord(group.getId(), group.getName(), group.getDescription(), null, null, List.of(), null, false);
        }
        List<UserInfo> users = group.getUsers().stream()
                .map(user -> new UserInfo(user.getId(), user.getFirstName(), user.getLastName(), user.getEmail()))
                .toList();
        return new GroupRecord(group.getId(), group.getName(), group.getDescription(), group.getCreatedBy().getId(),
                group.getCreatedAt(), users, group.getCode(), true);
    }
}
