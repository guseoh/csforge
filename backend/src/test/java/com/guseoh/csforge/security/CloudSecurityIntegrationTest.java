package com.guseoh.csforge.security;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.OidcLoginRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** cloud 보안 체인의 인증, allowlist, CSRF, 세션 무효화를 검증한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@ActiveProfiles("cloud")
class CloudSecurityIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_cloud_security_test");

    @Autowired
    MockMvc mockMvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ApplicationContext applicationContext;

    @Autowired
    SessionRepository<?> sessions;

    @Value("${local.server.port}")
    int port;

    @DynamicPropertySource
    static void cloudProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
        registry.add("spring.security.oauth2.client.registration.google.client-id", () -> "test-client");
        registry.add("spring.security.oauth2.client.registration.google.client-secret", () -> "test-secret");
        registry.add("csforge.security.allowed-email", () -> "owner@example.com");
    }

    @Test
    void auditIsOwnerOnlyAndDoesNotExposeCanonicalPayloads() throws Exception {
        mockMvc.perform(get("/api/content-sync/audit")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/content-sync/audit").with(oidcLogin().idToken(token -> token.claim("email", "other@example.com"))))
                .andExpect(status().isForbidden());
        var before = privateCounts();
        mockMvc.perform(get("/api/content-sync/audit").with(allowedLogin()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manifestDigest").isNotEmpty())
                .andExpect(jsonPath("$.items[*].before").doesNotExist())
                .andExpect(jsonPath("$.items[*].after").doesNotExist());
        org.junit.jupiter.api.Assertions.assertEquals(before, privateCounts());
    }

    @Test
    void rejectsUnauthenticatedApiRequestsWith401() throws Exception {
        mockMvc.perform(get("/api/learning-areas"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void allowsTheVerifiedConfiguredOidcIdentity() throws Exception {
        mockMvc.perform(get("/api/learning-areas").with(allowedLogin()))
                .andExpect(status().isOk());
    }

    @Test
    void rejectsAnAuthenticatedIdentityOutsideTheAllowlist() throws Exception {
        mockMvc.perform(get("/api/learning-areas").with(oidcLogin().idToken(token -> token
                        .claim("email", "other@example.com")
                        .claim("email_verified", true))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void requiresCsrfForStateChangingApiRequests() throws Exception {
        mockMvc.perform(post("/api/concepts/1/view").with(allowedLogin()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));

        mockMvc.perform(post("/api/concepts/1/view").with(allowedLogin()).with(csrf()))
                .andExpect(result -> assertNotEquals(403, result.getResponse().getStatus()));
    }

    @Test
    void migrationCreatesTheSpringSessionTables() {
        Integer sessionTables = jdbc.queryForObject("""
                select count(*)
                from information_schema.tables
                where table_schema = 'public'
                  and table_name in ('spring_session', 'spring_session_attributes')
                """, Integer.class);

        assertTrue(sessionTables != null && sessionTables == 2);
    }

    @Test
    void cloudContextUsesJdbcSessionRepositoryAndFilter() {
        assertTrue(!applicationContext.getBeansOfType(SessionRepository.class).isEmpty());
        assertTrue(applicationContext.containsBean("springSessionRepositoryFilter"));
    }

    @Test
    void cloudSessionCookieUsesSecureHttpOnlyAndLaxSameSiteAttributes() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/session").with(allowedLogin()))
                .andExpect(status().isOk())
                .andReturn();

        assertTrue(result.getResponse().getHeaders("Set-Cookie").stream()
                .anyMatch(cookie -> cookie.contains("SESSION=")
                        && cookie.contains("Secure")
                        && cookie.contains("HttpOnly")
                        && cookie.contains("SameSite=Lax")),
                () -> "Set-Cookie headers: " + result.getResponse().getHeaders("Set-Cookie"));
    }

    @Test
    void logoutInvalidatesTheAuthenticatedSession() throws Exception {
        MvcResult authenticated = mockMvc.perform(get("/api/auth/session").with(allowedLogin()))
                .andExpect(status().isOk())
                .andReturn();
        MockHttpSession session = (MockHttpSession) authenticated.getRequest().getSession(false);

        mockMvc.perform(post("/api/auth/logout").session(session).with(csrf()))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/auth/session").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false));
    }

    @Test
    void publicSessionNeverExposesAnUnapprovedIdentity() throws Exception {
        mockMvc.perform(get("/api/auth/session"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false))
                .andExpect(jsonPath("$.mode").value("CLOUD"))
                .andExpect(jsonPath("$.email").isEmpty())
                .andExpect(jsonPath("$.deniedAccount").isEmpty());
        for (boolean verified : new boolean[] { true, false }) {
            // The denied identity is shown back only masked, so the person can tell which account to switch from.
            mockMvc.perform(get("/api/auth/session").with(oidcLogin().idToken(token -> token
                            .claim("email", verified ? "other@example.com" : "owner@example.com")
                            .claim("email_verified", verified))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.authenticated").value(false))
                    .andExpect(jsonPath("$.email").isEmpty())
                    .andExpect(jsonPath("$.deniedAccount").value("o••••@example.com"));
        }
        mockMvc.perform(get("/api/auth/session").with(allowedLogin()))
                .andExpect(jsonPath("$.authenticated").value(true));
    }

    @Test
    void onlyExplicitPublicReadsAreAnonymous() throws Exception {
        for (String path : java.util.List.of("/api/public/learning-areas", "/api/public/learning-areas/java",
                "/api/public/learning-areas/java/outline", "/api/public/concepts",
                "/api/public/search?q=java", "/api/public/search/suggestions?q=java",
                "/api/public/search/filter-options", "/api/public/search/status")) {
            mockMvc.perform(get(path)).andExpect(status().isOk());
            mockMvc.perform(get(path).with(oidcLogin())).andExpect(status().isOk());
            for (String method : java.util.List.of("POST", "PATCH", "PUT", "DELETE")) {
                mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                                .request(org.springframework.http.HttpMethod.valueOf(method), path).with(csrf()))
                        .andExpect(status().isUnauthorized());
            }
        }
        mockMvc.perform(get("/api/public/unknown")).andExpect(status().isUnauthorized());
        for (String query : java.util.List.of("size=101", "size=0", "page=-1", "sort=VIEWED", "page=101&size=100")) {
            mockMvc.perform(get("/api/public/concepts?" + query)).andExpect(status().isBadRequest());
        }
        for (String path : java.util.List.of("/api/dashboard", "/api/quizzes/active", "/api/quizzes/1/result",
                "/api/wrong-notes", "/api/reviews", "/api/concepts/1", "/api/concepts/1/understanding",
                "/api/bookmark-categories", "/api/imports", "/api/search?q=java")) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(path).with(oidcLogin())).andExpect(status().isForbidden());
        }
        for (String path : java.util.List.of("/api/dashboard", "/api/quizzes/availability", "/api/quizzes/active",
                "/api/wrong-notes", "/api/reviews", "/api/bookmark-categories", "/api/canonical-bootstrap/status")) {
            mockMvc.perform(get(path).with(allowedLogin())).andExpect(status().is2xxSuccessful());
        }
        for (String path : java.util.List.of("/api/concepts/1/view", "/api/quizzes", "/api/reviews/quizzes",
                "/api/imports/preview", "/api/imports/apply", "/api/canonical-bootstrap")) {
            mockMvc.perform(post(path).with(csrf())).andExpect(status().isUnauthorized());
            mockMvc.perform(post(path).with(csrf()).with(oidcLogin())).andExpect(status().isForbidden());
        }
    }

    @Test
    void publicReaderExcludesPersonalFieldsAndDoesNotWriteHistory() throws Exception {
        long area = jdbc.queryForObject("select id from learning_area where slug = 'java'", Long.class);
        long topic = jdbc.queryForObject("""
                insert into topic (learning_area_id, content_key, slug, title, display_order, active)
                values (?, 'public-fixture', 'public-fixture', 'Public fixture', 1, true) returning id
                """, Long.class, area);
        long concept = jdbc.queryForObject("""
                insert into concept (topic_id, content_key, slug, title, summary, content_markdown, level, status, display_order)
                values (?, 'public-fixture.c', 'public-c', 'Public fixture concept', 'Public summary', 'Public body', 1, 'PUBLISHED', 1) returning id
                """, Long.class, topic);
        jdbc.update("insert into personal_note (concept_id, content) values (?, 'OWNER SECRET')", concept);
        long draft = jdbc.queryForObject("""
                insert into concept (topic_id, content_key, slug, title, content_markdown, level, status, display_order)
                values (?, 'public-fixture.draft', 'draft', 'SECRET_DRAFT', 'SECRET_DRAFT', 1, 'DRAFT', 2) returning id
                """, Long.class, topic);
        long reference = jdbc.queryForObject("""
                insert into reference (url, title, reference_type) values ('https://example.com/public-fixture', 'Public reference fixture', 'OFFICIAL') returning id
                """, Long.class);
        jdbc.update("insert into concept_reference (concept_id, reference_id, relation_note) values (?, ?, 'Public relation')", concept, reference);
        jdbc.update("insert into concept_reference (concept_id, reference_id, relation_note) values (?, ?, 'SECRET_DRAFT')", draft, reference);
        var before = privateCounts();
        mockMvc.perform(get("/api/public/concepts/" + concept))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Public fixture concept"))
                .andExpect(jsonPath("$.progress").doesNotExist())
                .andExpect(jsonPath("$.personalNote").doesNotExist());
        mockMvc.perform(get("/api/public/concepts/" + draft)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/search?q=SECRET_DRAFT"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalHits").value(0));
        mockMvc.perform(get("/api/public/concepts"))
                .andExpect(jsonPath("$.items[*].learningStatus").isEmpty());
        mockMvc.perform(get("/api/public/concepts?q=fixture&size=1&sort=TITLE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(concept));
        mockMvc.perform(get("/api/public/search?q=OWNER%20SECRET"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalHits").value(0));
        mockMvc.perform(get("/api/public/search/suggestions?q=개인"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[*].documentType").isEmpty());
        mockMvc.perform(get("/api/public/search?q=fixture&type=PERSONAL_NOTE"))
                .andExpect(status().isBadRequest());
        org.junit.jupiter.api.Assertions.assertEquals(before, privateCounts());
        mockMvc.perform(get("/api/concepts/" + concept).with(allowedLogin()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.personalNote.content").value("OWNER SECRET"));
        mockMvc.perform(post("/api/concepts/" + concept + "/view").with(allowedLogin()).with(csrf()))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals(before.get("concept_view_history") + 1,
                privateCounts().get("concept_view_history"));
        jdbc.update("update topic set active = false where id = ?", topic);
        mockMvc.perform(get("/api/public/concepts/" + concept)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/search?q=fixture"))
                .andExpect(jsonPath("$.totalHits").value(0));
    }


    @Test
    void revalidatesOnlyCanonicalPublicReadsWithoutIssuingCookies() throws Exception {
        for (String path : java.util.List.of("/api/public/learning-areas", "/api/public/learning-areas/java")) {
            var initial = mockMvc.perform(get(path))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "max-age=0, must-revalidate, public"))
                    .andExpect(header().string("Vary", "Accept"))
                    .andExpect(header().doesNotExist("Set-Cookie"))
                    .andExpect(header().doesNotExist("Pragma"))
                    .andExpect(header().doesNotExist("Expires"))
                    .andReturn().getResponse();
            String tag = initial.getHeader("ETag");
            assertTrue(tag != null && tag.startsWith("W/\""));
            mockMvc.perform(get(path).header("If-None-Match", "\"unmatched\", " + tag.substring(2)))
                    .andExpect(status().isNotModified())
                    .andExpect(header().string("ETag", tag))
                    .andExpect(header().string("Vary", "Accept"))
                    .andExpect(header().string("Cache-Control", initial.getHeader("Cache-Control")))
                    .andExpect(header().doesNotExist("Set-Cookie"))
                    .andExpect(content().bytes(new byte[0]));
            mockMvc.perform(get(path).header("If-None-Match", "\"old\""))
                    .andExpect(status().isOk())
                    .andExpect(header().string("ETag", tag))
                    .andExpect(content().bytes(initial.getContentAsByteArray()));
            mockMvc.perform(get(path).with(allowedLogin()).cookie(new Cookie("XSRF-TOKEN", "test-csrf"))
                            .header("Authorization", "Bearer test-only"))
                    .andExpect(status().isOk())
                    .andExpect(content().bytes(initial.getContentAsByteArray()));
        }

        for (String path : java.util.List.of("/api/public/learning-areas/java?ignored=1",
                "/api/public/concepts", "/api/public/learning-areas/java/outline", "/api/public/search/status")) {
            mockMvc.perform(get(path))
                    .andExpect(status().isOk())
                    .andExpect(header().doesNotExist("ETag"))
                    .andExpect(header().string("Cache-Control", containsString("no-store")));
        }
        mockMvc.perform(get("/api/public/learning-areas/java/"))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().doesNotExist("ETag"));
        mockMvc.perform(get("/api/public/learning-areas/does-not-exist").header("If-None-Match", "*"))
                .andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(header().doesNotExist("ETag"));
        mockMvc.perform(get("/api/public/learning-areas").accept("application/xml"))
                .andExpect(status().isNotAcceptable())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        mockMvc.perform(get("/api/learning-areas").header("If-None-Match", "*"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        mockMvc.perform(get("/api/learning-areas").with(oidcLogin()))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        mockMvc.perform(get("/api/learning-areas").with(allowedLogin()))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("ETag"))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void authSessionSuppliesCsrfForCookieHeaderLogoutAfterPublicRead() throws Exception {
        mockMvc.perform(get("/api/public/learning-areas"))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Set-Cookie"));
        mockMvc.perform(get("/oauth2/authorization/google"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Cache-Control", containsString("no-store")));

        try (var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            String origin = "http://127.0.0.1:" + port;
            var sessionUri = URI.create(origin + "/api/auth/session");
            var guestSession = client.send(HttpRequest.newBuilder(sessionUri).GET().build(),
                    HttpResponse.BodyHandlers.discarding());
            assertEquals(200, guestSession.statusCode());
            String csrfCookie = guestSession.headers().allValues("Set-Cookie").stream()
                    .filter(header -> header.startsWith("XSRF-TOKEN="))
                    .findFirst().orElseThrow(() -> new AssertionError("Session bootstrap did not issue a CSRF cookie"))
                    .split(";", 2)[0];
            String sessionCookie = storeOwnerCookie(sessions);
            var ownedSession = client.send(HttpRequest.newBuilder(sessionUri)
                    .header("Cookie", sessionCookie + "; " + csrfCookie).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, ownedSession.statusCode());
            assertTrue(ownedSession.body().contains("\"authenticated\":true"));
            assertTrue(ownedSession.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));

            var publicUri = URI.create(origin + "/api/public/learning-areas/java");
            var guest = client.send(HttpRequest.newBuilder(publicUri).GET().build(), HttpResponse.BodyHandlers.ofString());
            var owner = client.send(HttpRequest.newBuilder(publicUri).header("Cookie", sessionCookie + "; " + csrfCookie)
                    .GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, owner.statusCode());
            assertEquals(guest.body(), owner.body());
            assertEquals(guest.headers().firstValue("ETag").orElseThrow(), owner.headers().firstValue("ETag").orElseThrow());
            assertTrue(owner.headers().allValues("Set-Cookie").isEmpty());

            var logoutUri = URI.create(origin + "/api/auth/logout");
            var logout = HttpRequest.newBuilder(logoutUri).header("Cookie", sessionCookie + "; " + csrfCookie)
                    .POST(HttpRequest.BodyPublishers.noBody());
            assertEquals(403, client.send(logout.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
            var response = client.send(logout.header("X-XSRF-TOKEN", csrfCookie.split("=", 2)[1]).build(),
                    HttpResponse.BodyHandlers.discarding());
            assertEquals(204, response.statusCode());
            assertTrue(response.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
        }
    }

    private static <S extends Session> String storeOwnerCookie(SessionRepository<S> repository) {
        var idToken = OidcIdToken.withTokenValue("fixture")
                .claim("sub", "test-owner")
                .claim("email", "owner@example.com")
                .claim("email_verified", true)
                .build();
        var owner = new DefaultOidcUser(List.of(new SimpleGrantedAuthority("ROLE_USER")), idToken);
        var authentication = new OAuth2AuthenticationToken(owner, owner.getAuthorities(), "google");
        S session = repository.createSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                new SecurityContextImpl(authentication));
        repository.save(session);
        return "SESSION=" + Base64.getEncoder().encodeToString(session.getId().getBytes(StandardCharsets.UTF_8));
    }

    private java.util.Map<String, Long> privateCounts() {
        var counts = new java.util.LinkedHashMap<String, Long>();
        for (String table : java.util.List.of("personal_note", "concept_progress", "concept_view_history",
                "attempt", "wrong_note", "review_schedule", "quiz_session")) {
            counts.put(table, jdbc.queryForObject("select count(*) from " + table, Long.class));
        }
        return counts;
    }

    private OidcLoginRequestPostProcessor allowedLogin() {
        return oidcLogin().idToken(token -> token
                .claim("email", "owner@example.com")
                .claim("email_verified", true));
    }
}
