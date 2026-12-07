package com.guseoh.csforge.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.UUID;
import java.util.Base64;
import java.util.List;

import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** MockMvc의 CSRF 테스트 저장소 없이 실제 쿠키 및 클라우드 세션의 공개 조회를 검증한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("cloud")
class CloudPublicCacheTransportIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_cloud_cache_test");

    @Autowired
    SessionRepository<?> sessions;
    @Autowired
    JdbcTemplate jdbc;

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
    void authSessionSuppliesCsrfForCookieHeaderLogoutAfterPublicRead() throws Exception {

        try (var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            String origin = "http://127.0.0.1:" + port;
            var publicAreas = client.send(HttpRequest.newBuilder(URI.create(origin + "/api/public/learning-areas"))
                    .GET().build(), HttpResponse.BodyHandlers.discarding());
            assertEquals(200, publicAreas.statusCode());
            assertTrue(publicAreas.headers().allValues("Set-Cookie").isEmpty());

            var google = client.send(HttpRequest.newBuilder(URI.create(origin + "/oauth2/authorization/google"))
                    .GET().build(), HttpResponse.BodyHandlers.discarding());
            assertEquals(302, google.statusCode());
            assertTrue(google.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));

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
            verifyConceptRevalidation(client, origin, sessionCookie, csrfCookie);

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

    private void verifyConceptRevalidation(HttpClient client, String origin, String sessionCookie, String csrfCookie)
            throws Exception {
        long topicId = jdbc.queryForObject("""
                insert into topic(learning_area_id, content_key, slug, title)
                values ((select id from learning_area where slug = 'java'), 'transport.topic', 'transport', 'Transport')
                returning id
                """, Long.class);
        long conceptId = jdbc.queryForObject("""
                insert into concept(topic_id, content_key, slug, title, content_markdown, level, status)
                values (?, 'transport.concept', 'transport', 'Transport', 'Fixture body', 1, 'PUBLISHED')
                returning id
                """, Long.class, topicId);
        var publicUri = URI.create(origin + "/api/public/concepts/" + conceptId);
        var first = client.send(HttpRequest.newBuilder(publicUri).header("Cookie", csrfCookie).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(200, first.statusCode());
        var tag = first.headers().firstValue("ETag").orElseThrow();
        for (String cookie : List.of(csrfCookie, sessionCookie + "; " + csrfCookie)) {
            var conditional = client.send(HttpRequest.newBuilder(publicUri).header("Cookie", cookie)
                    .header("If-None-Match", tag).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(304, conditional.statusCode());
            assertEquals("", conditional.body());
            assertEquals(tag, conditional.headers().firstValue("ETag").orElseThrow());
            assertTrue(conditional.headers().allValues("Set-Cookie").isEmpty());
        }
        var privateUri = URI.create(origin + "/api/concepts/" + conceptId);
        for (String cookie : List.of(csrfCookie, sessionCookie + "; " + csrfCookie)) {
            var response = client.send(HttpRequest.newBuilder(privateUri).header("Cookie", cookie)
                    .header("If-None-Match", tag).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(cookie.equals(csrfCookie) ? 401 : 200, response.statusCode());
            assertTrue(response.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
            assertTrue(response.headers().firstValue("ETag").isEmpty());
        }
    }

    @Test
    void restoredRevisionGenerationCannotValidateAnOldRepresentation() throws Exception {
        long id = recoveryConcept("restore");
        var uri = URI.create("http://127.0.0.1:" + port + "/api/public/concepts/" + id);
        try (var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5)).build()) {
            var initial = get(client, uri, null);
            assertEquals(200, initial.statusCode());
            var version = jdbc.queryForMap("select generation, revision from public_content_revision where id = 1");
            long revision = ((Number) version.get("revision")).longValue();
            UUID generation = (UUID) version.get("generation");
            jdbc.update("update concept set title = 'Discarded future content' where id = ?", id);
            var discarded = get(client, uri, null);
            assertEquals(200, discarded.statusCode());
            String discardedTag = discarded.headers().firstValue("ETag").orElseThrow();

            // Model the restored rows and counter in an isolated database, not a production backup restore.
            // No traffic is admitted between rewinding the counter and rotating its generation.
            jdbc.update("update concept set title = 'Restored baseline' where id = ?", id);
            jdbc.update("update public_content_revision set revision = ? where id = 1", revision);
            jdbc.update("update concept set title = 'New history after restore' where id = ?", id);
            assertEquals(revision + 1, jdbc.queryForObject(
                    "select revision from public_content_revision where id = 1", Long.class));
            assertEquals(generation, jdbc.queryForObject(
                    "select generation from public_content_revision where id = 1", UUID.class));
            // Same id/representation/generation/revision would otherwise collide with discardedTag.
            assertTrue(discardedTag.endsWith("-" + generation + "-" + (revision + 1) + '"'));
            assertEquals(1, jdbc.update("update public_content_revision set generation = gen_random_uuid() where id = 1"));
            var restored = get(client, uri, discardedTag);
            assertEquals(200, restored.statusCode());
            assertTrue(restored.body().contains("New history after restore"));
            String tag = restored.headers().firstValue("ETag").orElseThrow();
            assertNotEquals(discardedTag, tag);
            assertEquals(304, get(client, uri, tag).statusCode());
            String oldRepresentation = tag.replace("public-concept-json-v1", "public-concept-json-v0");
            assertNotEquals(tag, oldRepresentation);
            assertEquals(200, get(client, uri, oldRepresentation).statusCode());
            jdbc.update("update concept set status = 'DRAFT' where id = ?", id);
            var withdrawn = get(client, uri, tag);
            assertEquals(404, withdrawn.statusCode());
            assertTrue(withdrawn.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
            assertTrue(withdrawn.headers().firstValue("ETag").isEmpty());
            System.out.println("PHASE5_DB restore_generation=PASS representation_version=PASS withdrawal=PASS");
        }
    }

    @Test
    void readinessAndPublicReadRecoverAfterIsolatedDatabaseConnectionOutage() throws Exception {
        long id = recoveryConcept("outage");
        String origin = "http://127.0.0.1:" + port;
        var readiness = URI.create(origin + "/actuator/health/readiness");
        var concept = URI.create(origin + "/api/public/concepts/" + id);
        String database = POSTGRES.getDatabaseName();
        assertEquals("csforge_cloud_cache_test", database);
        // PostgreSQL forbids disabling connections to the database of the administrative session.
        // Connect to the maintenance database in the same disposable container instead.
        String applicationUrl = POSTGRES.getJdbcUrl();
        String maintenanceUrl = applicationUrl.replace("/" + database, "/postgres");
        assertNotEquals(applicationUrl, maintenanceUrl);
        try (var admin = DriverManager.getConnection(maintenanceUrl, POSTGRES.getUsername(), POSTGRES.getPassword());
                var sql = admin.createStatement();
                var client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                        .connectTimeout(Duration.ofSeconds(5)).build()) {
            try (var identity = sql.executeQuery("select current_database()")) {
                assertTrue(identity.next());
                assertEquals("postgres", identity.getString(1));
            }
            assertEquals(200, get(client, readiness, null).statusCode());
            var initial = get(client, concept, null);
            assertEquals(200, initial.statusCode());
            String tag = initial.headers().firstValue("ETag").orElseThrow();
            try {
                sql.execute("ALTER DATABASE " + database + " ALLOW_CONNECTIONS false");
                // Target only the application database, never the maintenance database.
                try (var terminate = admin.prepareStatement("""
                        select pg_terminate_backend(pid, 5000) from pg_stat_activity
                        where datname = ? and backend_type = 'client backend'
                        """)) {
                    terminate.setString(1, database);
                    try (var terminated = terminate.executeQuery()) {
                        int count = 0;
                        while (terminated.next()) {
                            assertTrue(terminated.getBoolean(1), "application connection did not terminate");
                            count++;
                        }
                        assertTrue(count > 0, "expected at least one application connection");
                        System.out.println("PHASE5_DB terminated_application_connections=" + count);
                    }
                }
                assertEquals(503, get(client, readiness, null).statusCode());
                var unavailable = get(client, concept, tag);
                assertTrue(unavailable.statusCode() >= 500 && unavailable.statusCode() < 600);
                assertTrue(unavailable.headers().firstValue("ETag").isEmpty());
                System.out.println("PHASE5_DB outage_readiness=503 public_status=" + unavailable.statusCode());
            } finally {
                sql.execute("ALTER DATABASE " + database + " ALLOW_CONNECTIONS true");
            }
            HttpResponse<String> recovered = null;
            long deadline = System.nanoTime() + Duration.ofSeconds(20).toNanos();
            do {
                recovered = get(client, readiness, null);
                if (recovered.statusCode() == 200) break;
                Thread.sleep(250);
            } while (System.nanoTime() < deadline);
            assertEquals(200, recovered.statusCode());
            var unchanged = get(client, concept, tag);
            assertEquals(304, unchanged.statusCode());
            assertEquals(tag, unchanged.headers().firstValue("ETag").orElseThrow());
            assertEquals(200, get(client, concept, null).statusCode());
            System.out.println("PHASE5_DB readiness_recovered=200 conditional_read=304 full_read=200");
        }
    }

    private long recoveryConcept(String key) {
        long topicId = jdbc.queryForObject("""
                insert into topic(learning_area_id, content_key, slug, title)
                values ((select id from learning_area where slug = 'java'), ?, ?, 'Recovery')
                returning id
                """, Long.class, "recovery." + key + ".topic", "recovery-" + key);
        return jdbc.queryForObject("""
                insert into concept(topic_id, content_key, slug, title, content_markdown, level, status)
                values (?, ?, ?, 'Restored baseline', 'Fixture body', 1, 'PUBLISHED')
                returning id
                """, Long.class, topicId, "recovery." + key + ".concept", "recovery-" + key);
    }

    private HttpResponse<String> get(HttpClient client, URI uri, String tag) throws Exception {
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(12)).GET();
        if (tag != null) request.header("If-None-Match", tag);
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    static <S extends Session> String storeOwnerCookie(SessionRepository<S> repository) {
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
}
