package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.auth.AuthService.UserRole;
import com.skills.ai.web.ApiException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Registration, sign-in and account administration. */
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    public record LoginRequest(String email, String password) {}
    public record SwitchRoleRequest(UserRole role) {}
    public record RegisterRequest(@NotBlank @Size(max = 255) String fullName,
                                  @NotBlank @Email @Size(max = 255) String email,
                                  @NotBlank String password) {}

    private final AuthService auth;

    @GetMapping("/me")
    public UserProfile me() {
        return auth.getCurrentUser();
    }

    @GetMapping("/config")
    public Map<String, Object> config() {
        return Map.of("demoPersonasEnabled", auth.demoPersonasEnabled());
    }

    @GetMapping("/personas")
    public List<UserProfile> personas() {
        return auth.getAvailablePersonas();
    }

    @PostMapping("/login")
    public UserProfile login(@RequestBody LoginRequest request) {
        return auth.authenticateWithPassword(request.email(), request.password());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserProfile register(@Valid @RequestBody RegisterRequest request) {
        return auth.register(request.fullName(), request.email(), request.password());
    }

    @PostMapping("/switch-role")
    public UserProfile switchRole(@RequestBody SwitchRoleRequest request) {
        if (request.role() == null) throw ApiException.badRequest("role is required.");
        return auth.switchRole(request.role());
    }

    @PostMapping("/logout")
    public Map<String, Object> logout() {
        return Map.of("status", "LOGGED_OUT", "currentUser", auth.logout());
    }

    @PostMapping("/users/batch")
    @Transactional
    public Map<String, Object> saveUsers(@RequestBody List<UserProfile> profiles) {
        auth.requirePermission("MANAGE_RBAC");
        profiles.forEach(auth::upsertUserProfile);
        return Map.of("status", "SUCCESS", "upserted", profiles.size());
    }
}
