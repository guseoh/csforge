package com.guseoh.csforge.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.TimeUnit;

import com.guseoh.csforge.importcontent.application.CanonicalBootstrapService;
import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.session.SessionRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.ObjectMapper;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("cloud")
@EnabledIfEnvironmentVariable(named = "CSFORGE_HYBRID_AUDIT", matches = "1")
class HybridReaderPilotAuditTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_hybrid_audit");
    @Autowired CanonicalBootstrapService bootstrap;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManagerFactory entityManagerFactory;
    @Autowired ObjectMapper json;
    @Autowired SessionRepository<?> sessions;
    @Value("${local.server.port}") int port;

    @DynamicPropertySource
    static void cloudProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
        registry.add("spring.security.oauth2.client.registration.google.client-id", () -> "test-client");
        registry.add("spring.security.oauth2.client.registration.google.client-secret", () -> "test-secret");
        registry.add("csforge.security.allowed-email", () -> "owner@example.com");
    }

    @Test
    @Timeout(value = 20, unit = TimeUnit.MINUTES)
    void measuresPilotAndObservesChangedAndWithdrawnContent() throws Exception {
        assertTrue(bootstrap.bootstrap().success());
        List<Long> ids = List.of("java.core.language-types.pass-by-value",
                        "java.core.language-types.primitive-reference-values", "network-http.core.dns.iterative-resolution")
                .stream().map(key -> jdbc.queryForObject("select id from concept where content_key = ?", Long.class, key))
                .toList();
        long id = ids.getFirst();
        jdbc.update("insert into personal_note(concept_id, content) values (?, 'pilot-unsigned-private-note')", id);
        String origin = "http://127.0.0.1:" + port;
        String owner = CloudPublicCacheTransportIntegrationTest.storeOwnerCookie(sessions);
        String sha = Objects.requireNonNull(System.getenv("CSFORGE_BUILD_SHA"), "Set CSFORGE_BUILD_SHA");
        Path reports = Path.of("build/reports/hybrid-reader").toAbsolutePath();
        Files.createDirectories(reports);
        // The Vite Preview listener accepts HTTP/1.1 without negotiating an h2c upgrade.
        try (var http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build()) {
            var stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
            var rows = new java.util.ArrayList<String>();
            String publicUrl = origin + "/api/public/concepts/" + id;
            String tag = get(http, publicUrl).headers().firstValue("ETag").orElseThrow();
            for (var variant : List.of("public-200", "public-early-304", "public-session-304", "private-200")) {
                var request = HttpRequest.newBuilder(URI.create(variant.equals("private-200")
                        ? origin + "/api/concepts/" + id : publicUrl)).timeout(Duration.ofSeconds(8));
                if (variant.contains("304")) request.header("If-None-Match", tag);
                if (variant.equals("private-200") || variant.equals("public-session-304")) request.header("Cookie", owner);
                long before = stats.getPrepareStatementCount();
                var response = http.send(request.GET().build(), HttpResponse.BodyHandlers.ofByteArray());
                assertEquals(variant.contains("304") ? 304 : 200, response.statusCode());
                rows.add(json.writeValueAsString(java.util.Map.of("variant", variant, "sha", sha,
                        "status", response.statusCode(), "sql", stats.getPrepareStatementCount() - before,
                        "bodyBytes", response.body().length)));
            }
            Files.write(reports.resolve("origin-sql.jsonl"), rows, StandardCharsets.UTF_8);

            var process = new ProcessBuilder("node", "scripts/hybrid-reader-audit.mjs", origin, sha,
                    json.writeValueAsString(ids), reports.toString())
                    .directory(Path.of("../frontend").toFile()).redirectError(ProcessBuilder.Redirect.INHERIT);
            process.environment().put("CSFORGE_PILOT_OWNER_COOKIE", owner);
            var browser = process.start();
            try (var stdout = browser.inputReader(StandardCharsets.UTF_8)) {
                String result = stdout.readLine();
                assertTrue(result != null && result.startsWith("PILOT_READY "), () -> "Browser audit did not complete: " + result);
                String url = result.substring("PILOT_READY ".length()) + "/concepts/" + id + "?pilot=ssr";
                var initial = get(http, url);
                assertEquals(200, initial.statusCode());
                assertFalse(initial.body().contains("pilot-unsigned-private-note"));
                assertEquals("no-store", initial.headers().firstValue("Cache-Control").orElseThrow());
                assertTrue(initial.headers().firstValue("ETag").isEmpty());
                jdbc.update("update concept set title = 'Revised isolated reader' where id = ?", id);
                var changed = get(http, url);
                assertEquals(200, changed.statusCode());
                assertTrue(changed.body().contains("<h1>Revised isolated reader</h1>"));
                assertNotEquals(initial.headers().firstValue("X-Reader-Origin-Tag"),
                        changed.headers().firstValue("X-Reader-Origin-Tag"));
                jdbc.update("update concept set status = 'DRAFT' where id = ?", id);
                var withdrawn = get(http, url);
                assertEquals(404, withdrawn.statusCode());
                assertFalse(withdrawn.body().contains("Revised isolated reader"));
                Files.writeString(reports.resolve("revision.jsonl"), json.writeValueAsString(java.util.Map.of(
                        "sha", sha, "id", id, "statuses", List.of(200, 200, 404),
                        "initialTag", initial.headers().firstValue("X-Reader-Origin-Tag").orElseThrow(),
                        "changedTag", changed.headers().firstValue("X-Reader-Origin-Tag").orElseThrow())) + "\n");
                browser.getOutputStream().close();
                assertTrue(browser.waitFor(15, TimeUnit.SECONDS));
                assertEquals(0, browser.exitValue());
            } finally {
                if (browser.isAlive()) browser.destroyForcibly();
            }
        }
    }

    private HttpResponse<String> get(HttpClient client, String url) throws Exception {
        return client.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(8)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }
}
