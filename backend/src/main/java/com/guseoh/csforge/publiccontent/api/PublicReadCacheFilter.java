package com.guseoh.csforge.publiccontent.api;

import java.io.InputStream;
import java.time.Duration;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.session.web.http.SessionRepositoryFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/** 허용된 공개 JSON 표현에 재검증 정책과 응답 본문 기반 ETag를 적용한다. */
@Component
@Order(SessionRepositoryFilter.DEFAULT_ORDER - 1)
public class PublicReadCacheFilter extends ShallowEtagHeaderFilter {

    private static final CacheControl REVALIDATE =
            CacheControl.maxAge(Duration.ZERO).cachePublic().mustRevalidate();

    public PublicReadCacheFilter() {
        setWriteWeakETag(true);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !PublicReadCachePaths.matches(request);
    }

    @Override
    protected boolean isEligibleForEtag(HttpServletRequest request, HttpServletResponse response,
            int responseStatusCode, InputStream inputStream) {
        String contentType = response.getContentType();
        if (responseStatusCode != HttpServletResponse.SC_OK
                || response.containsHeader(HttpHeaders.SET_COOKIE)
                || contentType == null
                || !MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(contentType))) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
            return false;
        }

        // Security와 세션 필터의 응답 처리가 끝난 성공 표현만 기본 보안 캐시 정책을 대체한다.
        response.setHeader(HttpHeaders.CACHE_CONTROL, REVALIDATE.getHeaderValue());
        response.addHeader(HttpHeaders.VARY, HttpHeaders.ACCEPT);
        response.setHeader(HttpHeaders.PRAGMA, null);
        response.setHeader(HttpHeaders.EXPIRES, null);
        return super.isEligibleForEtag(request, response, responseStatusCode, inputStream);
    }
}
