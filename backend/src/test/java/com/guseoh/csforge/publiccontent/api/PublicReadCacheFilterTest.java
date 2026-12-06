package com.guseoh.csforge.publiccontent.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class PublicReadCacheFilterTest {

    @Test
    void leavesServerFailuresAndCookieBearingResponsesUncached() throws Exception {
        for (boolean issuesCookie : new boolean[] {false, true}) {
            var request = new MockHttpServletRequest("GET", "/api/public/concepts/123");
            request.addHeader("If-None-Match", "*");
            request.setAttribute(PublicReadCacheFilter.SNAPSHOT_TAG, "W/\"fixture\"");
            var response = new MockHttpServletResponse();
            int status = issuesCookie ? 200 : 500;
            new PublicReadCacheFilter().doFilter(request, response, (incoming, outgoing) -> {
                var http = (HttpServletResponse) outgoing;
                http.setStatus(status);
                http.setContentType("application/json");
                http.setHeader("Cache-Control", "public, max-age=60");
                if (issuesCookie) {
                    http.addHeader("Set-Cookie", "fixture=token");
                }
                http.getWriter().write("{}");
            });
            assertEquals(status, response.getStatus());
            assertEquals("no-store", response.getHeader("Cache-Control"));
            assertNull(response.getHeader("ETag"));
            assertEquals("{}", response.getContentAsString());
        }
    }

    @Test
    void refusesAnEarly304IfAnInnerFilterIssuesACookie() throws Exception {
        var request = new MockHttpServletRequest("GET", "/api/public/concepts/123");
        request.setAttribute(PublicReadCacheFilter.SNAPSHOT_TAG, "W/\"fixture\"");
        var response = new MockHttpServletResponse();
        new PublicReadCacheFilter().doFilter(request, response, (incoming, outgoing) -> {
            var http = (HttpServletResponse) outgoing;
            http.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
            http.addHeader("Set-Cookie", "fixture=token");
        });
        assertEquals(503, response.getStatus());
        assertEquals("no-store", response.getHeader("Cache-Control"));
        assertNull(response.getHeader("ETag"));
    }
}
