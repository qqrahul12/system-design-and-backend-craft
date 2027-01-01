package com.skills.ai.controller;

import com.skills.ai.auth.AuthService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.session.SessionStoreService;
import com.skills.ai.session.SessionSummary;
import com.skills.ai.web.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** The signed-in user's own conversations. */
@RestController
@RequestMapping("/api/v1/sessions")
@RequiredArgsConstructor
public class SessionController {

    private final SessionStoreService sessions;
    private final AuthService auth;

    @GetMapping
    public List<SessionSummary> list() {
        UserProfile user = auth.getCurrentUser();
        return user.isAuthenticated() ? sessions.listSessions(user.userId()) : List.of();
    }

    @GetMapping("/{id}")
    public SessionSummary get(@PathVariable String id) {
        return sessions.getSession(auth.requireAuthenticated().userId(), id)
                .orElseThrow(() -> ApiException.notFound("Session not found."));
    }

    @PostMapping
    public SessionSummary save(@RequestBody SessionSummary summary) {
        return sessions.saveSession(auth.requireAuthenticated().userId(), summary);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        if (!sessions.deleteSession(auth.requireAuthenticated().userId(), id)) throw ApiException.notFound("Session not found.");
        return ResponseEntity.noContent().build();
    }
}
