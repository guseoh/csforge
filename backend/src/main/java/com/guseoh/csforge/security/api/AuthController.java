package com.guseoh.csforge.security.api;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import com.guseoh.csforge.security.application.AllowedEmailPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** SPA가 local trusted access와 cloud 인증 세션을 구분하도록 현재 세션을 제공한다. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final String mode;
    private final ObjectProvider<AllowedEmailPolicy> allowedEmailPolicy;

    public AuthController(@Value("${csforge.security.mode:local}") String mode,
            ObjectProvider<AllowedEmailPolicy> allowedEmailPolicy) {
        this.mode = mode;
        this.allowedEmailPolicy = allowedEmailPolicy;
    }

    @GetMapping("/session")
    public AuthSessionResponse session(Authentication authentication) {
        if ("local".equalsIgnoreCase(mode)) {
            return AuthSessionResponse.local();
        }
        if (authentication == null || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof OAuth2User user)) {
            return AuthSessionResponse.anonymous();
        }
        String email = user.getAttribute("email");
        boolean owner = allowedEmailPolicy.getObject().isAllowed(email, user.getAttribute("email_verified"));
        return owner ? AuthSessionResponse.owner(email) : AuthSessionResponse.denied(email);
    }
}
