package com.skills.ai.config;

import com.skills.ai.util.JsonUtils;
import com.skills.ai.web.ApiErrorHandler;
import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Default-deny: an endpoint needs a signed-in user unless it is listed here as public.
 * Controllers add the permission or ownership check.
 */
@Configuration
public class SecurityConfig {

    private static final String[] PUBLIC_READS = {
            "/api/v1/movies/**", "/api/v1/concessions/menu", "/api/v1/promos/active", "/api/v1/config",
            "/api/v1/tickets/seats", "/api/v1/tickets/seat-tiers", "/api/v1/tickets/seats/stream", "/api/v1/agents/roster",
            "/api/v1/sessions", "/api/v1/chat/stream",
            "/api/v1/auth/me", "/api/v1/auth/config", "/api/v1/auth/personas",
            "/actuator/health", "/actuator/health/**"};

    private static final String[] PUBLIC_WRITES = {
            "/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/switch-role", "/api/v1/auth/logout",
            "/api/v1/chat", "/api/v1/rag/query", "/api/v1/promos/evaluate",
            "/api/v1/tickets/quote", "/api/v1/concessions/quote", "/api/v1/concessions/recommend"};

    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        return http
                .cors(Customizer.withDefaults())
                // Cross-site writes are stopped by the SameSite cookie and by the CORS filter, which answers
                // 403 to any Origin that is not on the allow list. There is no form login to protect.
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(a -> a
                        .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, PUBLIC_READS).permitAll()
                        .requestMatchers(HttpMethod.POST, PUBLIC_WRITES).permitAll()
                        .anyRequest().authenticated())
                .exceptionHandling(e -> e.authenticationEntryPoint((request, response, failure) -> {
                    response.setStatus(HttpStatus.UNAUTHORIZED.value());
                    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                    response.getWriter().write(JsonUtils.toJson(
                            ApiErrorHandler.body(HttpStatus.UNAUTHORIZED, "Please sign in.")));
                }))
                .build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(@Value("${cinemind.web.allowed-origins}") List<String> origins) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(origins);
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Content-Type", "Idempotency-Key", "Last-Event-ID"));
        cors.setAllowCredentials(true);
        cors.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }

    /** Sign-in goes through AuthService. This stops Spring Boot creating a default account. */
    @Bean
    UserDetailsService noDefaultAccount() {
        return name -> {
            throw new UsernameNotFoundException("not used");
        };
    }
}
