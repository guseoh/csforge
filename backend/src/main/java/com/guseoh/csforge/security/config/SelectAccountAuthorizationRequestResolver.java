package com.guseoh.csforge.security.config;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestResolver;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;

/**
 * 거부된 계정에서 다시 로그인할 때 Google이 같은 계정으로 자동 로그인하지 않도록 계정 선택 화면을 요청한다.
 *
 * <p>{@code /oauth2/authorization/google?select_account}처럼 요청한 경우에만 {@code prompt=select_account}를 붙이고,
 * 일반 로그인은 기본 인가 요청을 그대로 쓴다.
 */
final class SelectAccountAuthorizationRequestResolver implements OAuth2AuthorizationRequestResolver {

    static final String SELECT_ACCOUNT_PARAMETER = "select_account";

    private final OAuth2AuthorizationRequestResolver delegate;

    SelectAccountAuthorizationRequestResolver(ClientRegistrationRepository clientRegistrationRepository) {
        this(new DefaultOAuth2AuthorizationRequestResolver(clientRegistrationRepository,
                OAuth2AuthorizationRequestRedirectFilter.DEFAULT_AUTHORIZATION_REQUEST_BASE_URI));
    }

    SelectAccountAuthorizationRequestResolver(OAuth2AuthorizationRequestResolver delegate) {
        this.delegate = delegate;
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request) {
        return withAccountSelection(request, delegate.resolve(request));
    }

    @Override
    public OAuth2AuthorizationRequest resolve(HttpServletRequest request, String clientRegistrationId) {
        return withAccountSelection(request, delegate.resolve(request, clientRegistrationId));
    }

    private static OAuth2AuthorizationRequest withAccountSelection(HttpServletRequest request,
            OAuth2AuthorizationRequest authorizationRequest) {
        if (authorizationRequest == null || request.getParameter(SELECT_ACCOUNT_PARAMETER) == null) {
            return authorizationRequest;
        }
        return OAuth2AuthorizationRequest.from(authorizationRequest)
                .additionalParameters(parameters -> parameters.put("prompt", "select_account"))
                .build();
    }
}
