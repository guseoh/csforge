package com.guseoh.csforge.publiccontent.api;

import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpMethod;

/** 조건부 캐시와 CSRF 쿠키 지연 발급을 허용하는 공개 GET 경로를 정의한다. */
public final class PublicReadCachePaths {

    private static final Pattern PATHS = Pattern.compile(
            "/api/public/(?:learning-areas(?:/[a-z0-9]+(?:-[a-z0-9]+)*)?|concepts/[1-9][0-9]*)");

    private PublicReadCachePaths() {
    }

    public static boolean matches(HttpServletRequest request) {
        return HttpMethod.GET.matches(request.getMethod())
                && request.getQueryString() == null
                && PATHS.matcher(request.getRequestURI().substring(request.getContextPath().length())).matches();
    }
}
