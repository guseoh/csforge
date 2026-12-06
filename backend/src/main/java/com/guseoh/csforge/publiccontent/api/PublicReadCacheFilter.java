package com.guseoh.csforge.publiccontent.api;

import java.io.InputStream;
import java.time.Duration;
import java.util.Collections;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.http.CacheControl;
import org.springframework.http.ETag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.session.web.http.SessionRepositoryFilter;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.ShallowEtagHeaderFilter;
import org.springframework.web.context.request.ServletWebRequest;

/** 세션 처리가 끝난 공개 JSON에 캐시 정책과 스냅샷 또는 본문 기반 ETag를 적용한다. */
@Component
@Order(SessionRepositoryFilter.DEFAULT_ORDER - 1)
public class PublicReadCacheFilter extends ShallowEtagHeaderFilter {

    static final String SNAPSHOT_TAG = PublicReadCacheFilter.class.getName() + ".snapshotTag";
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
        String snapshotTag = (String) request.getAttribute(SNAPSHOT_TAG);
        boolean earlyValidated = responseStatusCode == HttpServletResponse.SC_NOT_MODIFIED && snapshotTag != null;
        boolean okJson = responseStatusCode == HttpServletResponse.SC_OK && contentType != null
                && MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(contentType));
        if (response.containsHeader(HttpHeaders.SET_COOKIE) || !(earlyValidated || okJson)) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, CacheControl.noStore().getHeaderValue());
            if (earlyValidated) {
                // 인증 필터가 예상 밖의 쿠키를 발급하면 본문 없는 캐시 응답을 사용하지 않는다.
                response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            }
            return false;
        }

        // Security와 세션 필터의 응답 처리가 끝난 성공 표현만 기본 보안 캐시 정책을 대체한다.
        response.setHeader(HttpHeaders.CACHE_CONTROL, REVALIDATE.getHeaderValue());
        response.addHeader(HttpHeaders.VARY, HttpHeaders.ACCEPT);
        response.setHeader(HttpHeaders.PRAGMA, null);
        response.setHeader(HttpHeaders.EXPIRES, null);
        if (snapshotTag != null) {
            // 직렬화 전에 ETag를 쓰면 Spring의 응답 버퍼가 우회되어 최종 쿠키를 검사할 수 없다.
            response.setHeader(HttpHeaders.ETAG, snapshotTag);
            if (!earlyValidated && matchesSnapshotTag(request, snapshotTag)) {
                response.resetBuffer();
                response.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
            }
            return false;
        }
        return super.isEligibleForEtag(request, response, responseStatusCode, inputStream);
    }

    static boolean matchesSnapshotTag(HttpServletRequest request, String tag) {
        // Spring 7.0.8의 ServletWebRequest는 안전한 메서드에서 "*"를 일치시키지 않는다.
        return Collections.list(request.getHeaders(HttpHeaders.IF_NONE_MATCH)).stream()
                .flatMap(value -> ETag.parse(value).stream()).anyMatch(ETag::isWildcard)
                || new ServletWebRequest(request).checkNotModified(tag);
    }
}
