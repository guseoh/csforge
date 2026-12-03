package com.guseoh.csforge.security.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

/** 계정 선택이 필요한 재로그인 요청에만 Google 계정 선택 화면을 요청하는지 검증한다. */
class SelectAccountAuthorizationRequestResolverTest {

    private final OAuth2AuthorizationRequest base = OAuth2AuthorizationRequest.authorizationCode()
            .authorizationUri("https://accounts.example.test/o/oauth2/auth")
            .clientId("client")
            .redirectUri("https://app.example.test/login/oauth2/code/google")
            .state("state")
            .additionalParameters(Map.of("nonce", "n"))
            .build();
    private final OAuth2AuthorizationRequestResolver delegate = new OAuth2AuthorizationRequestResolver() {
        @Override
        public OAuth2AuthorizationRequest resolve(jakarta.servlet.http.HttpServletRequest request) {
            return base;
        }

        @Override
        public OAuth2AuthorizationRequest resolve(jakarta.servlet.http.HttpServletRequest request, String id) {
            return base;
        }
    };
    private final SelectAccountAuthorizationRequestResolver resolver = new SelectAccountAuthorizationRequestResolver(delegate);

    @Test
    void addsPromptOnlyWhenAccountSelectionIsRequested() {
        MockHttpServletRequest selecting = new MockHttpServletRequest("GET", "/oauth2/authorization/google");
        selecting.setParameter(SelectAccountAuthorizationRequestResolver.SELECT_ACCOUNT_PARAMETER, "");

        OAuth2AuthorizationRequest withPrompt = resolver.resolve(selecting);
        assertEquals("select_account", withPrompt.getAdditionalParameters().get("prompt"));
        assertEquals("n", withPrompt.getAdditionalParameters().get("nonce"));

        OAuth2AuthorizationRequest plain = resolver.resolve(new MockHttpServletRequest("GET", "/oauth2/authorization/google"));
        assertFalse(plain.getAdditionalParameters().containsKey("prompt"));
    }
}
