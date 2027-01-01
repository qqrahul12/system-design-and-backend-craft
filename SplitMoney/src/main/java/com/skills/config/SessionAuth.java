package com.skills.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;

/** Requires a logged-in session for everything except registering and logging in. */
public class SessionAuth implements HandlerInterceptor {

    /** Session attribute holding the id of the logged-in user. Read it with {@code @SessionAttribute(USER_ID)}. */
    public static final String USER_ID = "userId";

    public static void logIn(HttpServletRequest request, String userId) {
        HttpSession session = request.getSession();
        request.changeSessionId(); // a session id from before the login must not become an authenticated one
        session.setAttribute(USER_ID, userId);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (CorsUtils.isPreFlightRequest(request) || isPublic(request)) {
            return true;
        }
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(USER_ID) == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not logged in");
        }
        return true;
    }

    private static boolean isPublic(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return HttpMethod.POST.matches(request.getMethod()) && (path.equals("/user") || path.equals("/user/login"));
    }
}
