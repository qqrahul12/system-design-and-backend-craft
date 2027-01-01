package com.skills.model;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Getter
@Entity @Table(name = "groups")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Group {
    private static final String CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final int CODE_LENGTH = 12;
    private static final SecureRandom RANDOM = new SecureRandom(); // whoever knows the code can join

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;
    @Setter
    private String name;
    @Setter
    private String description;

    @Column(length = CODE_LENGTH, unique = true)
    private String code;

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User createdBy;
    private String createdAt;

    @ManyToMany(mappedBy = "groups")
    private Set<User> users = new HashSet<>();

    public Group(String name, String description, User createdBy) {
        this.name = name;
        this.description = description;
        this.createdBy = createdBy;
        this.createdAt = LocalDateTime.now().toString();
        this.code = RANDOM.ints(CODE_LENGTH, 0, CODE_CHARS.length())
                .collect(StringBuilder::new, (sb, i) -> sb.append(CODE_CHARS.charAt(i)), StringBuilder::append)
                .toString();
    }

    /** Adds a member on both sides of the relationship; the user side is the one that is stored. */
    public void addUser(User user) {
        this.users.add(user);
        user.getGroups().add(this);
    }

    public void removeAllUsers() {
        users.forEach(user -> user.getGroups().remove(this));
        users.clear();
    }

    public boolean hasMember(String userId) {
        return users.stream().anyMatch(user -> user.getId().equals(userId));
    }
}
