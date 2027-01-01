package com.skills.request;

import jakarta.validation.constraints.NotBlank;

/** Applies to the logged-in user; email and password cannot be changed here. */
public record UpdateUserRequest(
        @NotBlank(message = "First name cannot be blank")
        String firstName,
        String lastName,
        String phoneNumber
) {}
