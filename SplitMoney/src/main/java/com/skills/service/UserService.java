package com.skills.service;

import com.skills.model.User;
import com.skills.model.UserRecord;
import com.skills.repository.UserRepository;
import com.skills.request.RegisterUserRequest;
import com.skills.request.UpdateUserRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Transactional(readOnly = true)
    public UserRecord findById(String id, String callerId) {
        requireSelf(id, callerId);
        return UserRecord.fromUser(require(id));
    }

    @Transactional(readOnly = true)
    public Optional<UserRecord> verifyUser(String email, String password) {
        return userRepository.findByEmail(normalise(email))
                .filter(user -> passwordEncoder.matches(password, user.getPasswordHash()))
                .map(UserRecord::fromUser);
    }

    public UserRecord register(RegisterUserRequest request) {
        String email = normalise(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        }
        return UserRecord.fromUser(userRepository.save(new User(request.firstName(), request.lastName(), email,
                request.phoneNumber(), passwordEncoder.encode(request.password()))));
    }

    public void update(String callerId, UpdateUserRequest request) {
        User user = require(callerId);
        user.setFirstName(request.firstName());
        user.setLastName(request.lastName());
        user.setPhoneNumber(request.phoneNumber());
    }

    public void delete(String id, String callerId) {
        requireSelf(id, callerId);
        userRepository.delete(require(id));
    }

    private User require(String id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private static void requireSelf(String id, String callerId) {
        if (!id.equals(callerId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You can only access your own account");
        }
    }

    private static String normalise(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
