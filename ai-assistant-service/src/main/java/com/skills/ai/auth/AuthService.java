package com.skills.ai.auth;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.skills.ai.web.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import lombok.Builder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import static com.skills.ai.persistence.queries.UserSqlQueries.*;

/**
 * Accounts, sign-in and permission checks.
 *
 * <p>Identity comes only from the server-side session, which holds a user id. The profile,
 * role and permissions are read from PostgreSQL, so revoking access takes effect at once.
 * Nothing the client sends (headers, body fields) can select an identity or a role.</p>
 */
@Slf4j
@Service
public class AuthService {

    public enum UserRole {
        VIP_PATRON, EXECUTIVE_ADMIN, CINEMA_MANAGER, AUDITORIUM_USHER, STANDARD_GUEST, ANONYMOUS
    }

    @Builder
    public record UserProfile(
            String userId,
            String fullName,
            String email,
            @JsonIgnore String passwordHash,
            UserRole role,
            String roleDisplayName,
            String membershipTier,
            double discountRate,
            String avatarUrl,
            List<String> permissions,
            Instant lastLogin,
            @JsonProperty("isAuthenticated") boolean isAuthenticated
    ) {}

    public static final UserProfile ANONYMOUS_USER = UserProfile.builder()
            .userId("usr-guest-anon")
            .fullName("Guest Visitor")
            .email("")
            .passwordHash("")
            .role(UserRole.ANONYMOUS)
            .roleDisplayName("Guest (Not Signed In)")
            .membershipTier("None")
            .avatarUrl("")
            .permissions(List.of("VIEW_MOVIES", "VIEW_SHOWTIMES", "CHAT_CONCIERGE"))
            .isAuthenticated(false)
            .build();

    /** Roles only an executive administrator may hand out or edit. */
    private static final Set<UserRole> PRIVILEGED = EnumSet.of(UserRole.EXECUTIVE_ADMIN, UserRole.CINEMA_MANAGER);

    /** Hash of the default password once published in this repository. Never accepted again. */
    private static final String RETIRED_DEFAULT_HASH = "$2a$10$nb893xmrMDBoH8VRVIEr1Olwal7qhPjXZZFn1vYI1DOINoBWZ4ruK";

    private static final String REQUEST_CACHE = AuthService.class.getName() + ".profile";

    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String unknownUserHash = encoder.encode(UUID.randomUUID().toString());
    private final boolean demoPersonas;
    private final String adminEmail;
    private final String adminPassword;

    public AuthService(JdbcTemplate jdbc,
                       @Value("${cinemind.auth.demo-personas:false}") boolean demoPersonas,
                       @Value("${cinemind.auth.admin-email:}") String adminEmail,
                       @Value("${cinemind.auth.admin-password:}") String adminPassword) {
        this.jdbc = jdbc;
        this.demoPersonas = demoPersonas;
        this.adminEmail = adminEmail;
        this.adminPassword = adminPassword;
    }

    /** Creates the configured administrator, or resets their password. */
    @EventListener(ApplicationReadyEvent.class)
    public void bootstrapAdministrator() {
        if (demoPersonas) log.warn("Demo personas are ON: anyone can sign in to the seeded accounts.");
        if (adminEmail.isBlank() || adminPassword.isBlank()) return;
        checkPassword(adminPassword);
        jdbc.update(UPSERT_ADMINISTRATOR, "usr-" + UUID.randomUUID(), "Administrator", normalize(adminEmail),
                encoder.encode(adminPassword), UserRole.EXECUTIVE_ADMIN.name(), "Administrator",
                String.join(",", getDefaultPermissionsForRole(UserRole.EXECUTIVE_ADMIN)));
        log.info("Configured administrator account is ready.");
    }

    // ------------------------------------------------------------------ identity

    public UserProfile getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            return ANONYMOUS_USER;
        }
        HttpServletRequest request = currentRequest();
        if (request != null && request.getAttribute(REQUEST_CACHE) instanceof UserProfile cached
                && cached.userId().equals(auth.getName())) {
            return cached;
        }
        UserProfile user = findById(auth.getName());
        if (user == null) return ANONYMOUS_USER;
        if (request != null) request.setAttribute(REQUEST_CACHE, user);
        return user;
    }

    public UserProfile findById(String userId) {
        return first(jdbc.query(SELECT_USER_BY_ID, AuthService::mapRow, userId));
    }

    public UserProfile findProfileByEmail(String email) {
        return email == null || email.isBlank() ? null
                : first(jdbc.query(SELECT_USER_BY_EMAIL, AuthService::mapRow, normalize(email)));
    }

    public boolean isAuthenticated() {
        return getCurrentUser().isAuthenticated();
    }

    public boolean hasPermission(String permission) {
        UserProfile user = getCurrentUser();
        return user.isAuthenticated() && user.permissions().contains(permission);
    }

    public UserProfile requireAuthenticated() {
        UserProfile user = getCurrentUser();
        if (!user.isAuthenticated()) throw ApiException.unauthorized("Please sign in.");
        return user;
    }

    public UserProfile requirePermission(String permission) {
        UserProfile user = requireAuthenticated();
        if (!user.permissions().contains(permission)) {
            throw ApiException.forbidden("You do not have permission to do this.");
        }
        return user;
    }

    public UserProfile requireRole(UserRole... roles) {
        UserProfile user = requireAuthenticated();
        if (!Arrays.asList(roles).contains(user.role())) {
            throw ApiException.forbidden("You do not have permission to do this.");
        }
        return user;
    }

    // ------------------------------------------------------------------ sign in / out

    public UserProfile authenticateWithPassword(String email, String password) {
        UserProfile user = findProfileByEmail(email);
        String hash = user == null || user.passwordHash() == null || user.passwordHash().isBlank()
                ? unknownUserHash : user.passwordHash(); // same work either way, so timing reveals nothing
        boolean matches = password != null && encoder.matches(password, hash);
        if (!matches || user == null || encoder.matches(password, RETIRED_DEFAULT_HASH)) {
            throw ApiException.unauthorized("Invalid email or password.");
        }
        return startSession(user);
    }

    public UserProfile register(String fullName, String email, String password) {
        checkPassword(password);
        if (findProfileByEmail(email) != null) throw ApiException.conflict("An account with this email already exists.");
        String userId = "usr-" + UUID.randomUUID().toString().substring(0, 18);
        int created = jdbc.update(INSERT_PATRON, userId, fullName.trim(), normalize(email), encoder.encode(password),
                UserRole.STANDARD_GUEST.name(), "Standard Patron", "General Member",
                String.join(",", getDefaultPermissionsForRole(UserRole.STANDARD_GUEST)));
        if (created == 0) throw ApiException.conflict("An account with this email already exists.");
        return startSession(findById(userId));
    }

    public boolean demoPersonasEnabled() {
        return demoPersonas;
    }

    public List<UserProfile> getAvailablePersonas() {
        return demoPersonas ? jdbc.query(SELECT_SEEDED_USERS, AuthService::mapRow) : List.of();
    }

    public UserProfile switchRole(UserRole role) {
        if (!demoPersonas) throw ApiException.forbidden("Demo accounts are turned off.");
        if (role == UserRole.ANONYMOUS) return logout();
        return getAvailablePersonas().stream().filter(p -> p.role() == role).findFirst()
                .map(this::startSession)
                .orElseThrow(() -> ApiException.notFound("No demo account has that role."));
    }

    public UserProfile logout() {
        HttpServletRequest request = currentRequest();
        HttpSession session = request == null ? null : request.getSession(false);
        if (session != null) session.invalidate();
        if (request != null) request.removeAttribute(REQUEST_CACHE);
        SecurityContextHolder.clearContext();
        return ANONYMOUS_USER;
    }

    private UserProfile startSession(UserProfile user) {
        HttpServletRequest request = currentRequest();
        if (request == null) throw new IllegalStateException("Signing in needs an HTTP request");
        request.getSession(true);
        request.changeSessionId(); // a session id planted before sign-in is useless afterwards
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(user.userId(), null, List.of()));
        SecurityContextHolder.setContext(context);
        request.getSession().setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
        request.setAttribute(REQUEST_CACHE, user);
        return user;
    }

    // ------------------------------------------------------------------ account administration

    /** Creates or edits an account. New accounts cannot sign in until a password is set for them. */
    public void upsertUserProfile(UserProfile profile) {
        UserProfile actor = requirePermission("MANAGE_RBAC");
        if (profile.userId() == null || profile.fullName() == null || profile.email() == null || profile.role() == null
                || profile.role() == UserRole.ANONYMOUS) {
            throw ApiException.badRequest("userId, fullName, email and a valid role are required.");
        }
        List<String> allowed = getDefaultPermissionsForRole(profile.role());
        List<String> permissions = profile.permissions() == null ? allowed : profile.permissions();
        if (actor.role() != UserRole.EXECUTIVE_ADMIN) {
            UserProfile existing = findById(profile.userId());
            if (PRIVILEGED.contains(profile.role()) || (existing != null && PRIVILEGED.contains(existing.role()))
                    || !allowed.containsAll(permissions)) {
                throw ApiException.forbidden("Only an executive administrator can manage privileged accounts.");
            }
        }
        jdbc.update(UPSERT_USER_PROFILE, profile.userId(), profile.fullName(), normalize(profile.email()), "",
                profile.role().name(), profile.roleDisplayName(), profile.membershipTier(), profile.discountRate(),
                profile.avatarUrl(), String.join(",", permissions), true);
        log.info("Account {} saved with role {} by {}", profile.userId(), profile.role(), actor.userId());
    }

    public static List<String> getDefaultPermissionsForRole(UserRole role) {
        return switch (role) {
            case EXECUTIVE_ADMIN -> List.of(
                    "VIEW_BOX_OFFICE", "DYNAMIC_YIELD_SURGE", "CATALOG_MUTATE", "APM_TRACES",
                    "LLMOPS_TELEMETRY", "RAG_INGESTION", "AGENT_ORCHESTRATE", "ADMIN_ACCESS",
                    "SCAN_GATE_PASS", "MANAGE_RBAC", "MANAGE_FNB_MENU");
            case CINEMA_MANAGER -> List.of(
                    "VIEW_MOVIES", "BOOK_SEATS", "ORDER_FNB", "VIEW_TICKETS",
                    "SCAN_GATE_PASS", "DISPATCH_FNB_ORDER", "MANAGE_FNB_MENU",
                    "MANAGE_THEATRE", "DYNAMIC_YIELD_SURGE", "VIEW_BOX_OFFICE",
                    "CATALOG_MUTATE", "MANAGE_RBAC", "ADMIN_ACCESS");
            case AUDITORIUM_USHER -> List.of(
                    "SCAN_GATE_PASS", "OVERRIDE_TURNSTILE", "DISPATCH_FNB_ORDER", "WAYFINDER_GUIDE");
            case VIP_PATRON -> List.of(
                    "BOOK_SEATS", "ORDER_FNB", "VIP_RECLINER_ACCESS", "HEATED_SEATS",
                    "IN_SEAT_DELIVERY", "VIEW_TICKETS", "AGENT_ORCHESTRATE");
            case STANDARD_GUEST -> List.of("BOOK_SEATS", "ORDER_FNB", "VIEW_TICKETS");
            case ANONYMOUS -> List.of("VIEW_MOVIES", "VIEW_SHOWTIMES", "CHAT_CONCIERGE");
        };
    }

    // ------------------------------------------------------------------ helpers

    private static void checkPassword(String password) {
        // BCrypt ignores everything past 72 bytes.
        if (password == null || password.length() < 8 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.badRequest("Password must be 8 to 72 characters.");
        }
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static UserProfile first(List<UserProfile> users) {
        return users.isEmpty() ? null : users.get(0);
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes a ? a.getRequest() : null;
    }

    private static UserProfile mapRow(ResultSet rs, int rowNum) throws SQLException {
        String csv = rs.getString("permissions_csv");
        return UserProfile.builder()
                .userId(rs.getString("user_id"))
                .fullName(rs.getString("full_name"))
                .email(rs.getString("email"))
                .passwordHash(rs.getString("password_hash"))
                .role(UserRole.valueOf(rs.getString("role")))
                .roleDisplayName(rs.getString("role_display_name"))
                .membershipTier(rs.getString("membership_tier"))
                .discountRate(rs.getDouble("discount_rate"))
                .avatarUrl(rs.getString("avatar_url"))
                .permissions(csv == null || csv.isBlank() ? List.of()
                        : Arrays.stream(csv.split(",")).map(String::trim).toList())
                .lastLogin(Instant.now())
                .isAuthenticated(true)
                .build();
    }
}
