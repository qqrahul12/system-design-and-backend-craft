package com.skills.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.nio.charset.StandardCharsets;

public record RegisterUserRequest(
        @NotBlank(message = "First name cannot be blank")
        String firstName,
        String lastName,
        @NotBlank(message = "Email cannot be blank")
        @Email(message = "Email is not valid")
        String email,
        String phoneNumber,
        @NotBlank(message = "Password cannot be blank")
        @Size(min = 8, message = "Password must have at least 8 characters")
        String password
) {
    /** BCrypt reads only the first 72 bytes. */
    @jakarta.validation.constraints.AssertTrue(message = "Password is too long")
    boolean isPasswordWithinBcryptLimit() {
        return password == null || password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

    /** Keeps the password out of logs. */
    @Override
    public String toString() {
        return "RegisterUserRequest[email=" + email + "]";
    }
}
