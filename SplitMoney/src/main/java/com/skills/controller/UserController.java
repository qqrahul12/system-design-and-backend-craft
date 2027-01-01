package com.skills.controller;

import com.skills.config.SessionAuth;
import com.skills.model.UserRecord;
import com.skills.request.LoginRequest;
import com.skills.request.RegisterUserRequest;
import com.skills.request.UpdateUserRequest;
import com.skills.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/user")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;

    @GetMapping("/{id}")
    public UserRecord getUserById(@PathVariable String id, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        return userService.findById(id, callerId);
    }

    /** Registers and logs in. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserRecord createUser(@RequestBody @Valid RegisterUserRequest request, HttpServletRequest httpRequest) {
        UserRecord user = userService.register(request);
        SessionAuth.logIn(httpRequest, user.id());
        return user;
    }

    /** Updates the logged-in user. */
    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateUser(@RequestBody @Valid UpdateUserRequest request, @SessionAttribute(SessionAuth.USER_ID) String callerId) {
        userService.update(callerId, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable String id, @SessionAttribute(SessionAuth.USER_ID) String callerId, HttpSession session) {
        userService.delete(id, callerId);
        session.invalidate();
    }

    @PostMapping("/login")
    public Map<String, Object> loginUser(@RequestBody @Valid LoginRequest credentials, HttpServletRequest httpRequest) {
        UserRecord user = userService.verifyUser(credentials.email(), credentials.password())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
        SessionAuth.logIn(httpRequest, user.id());
        return Map.of("message", "Login successful", "user", user);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logoutUser(HttpSession session) {
        session.invalidate();
    }
}
