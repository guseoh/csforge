package com.guseoh.csforge.performance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import com.guseoh.csforge.importcontent.application.CanonicalBootstrapService;
import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.ObjectMapper;

/** 실제 Cloud HTTP 체인과 격리 PostgreSQL에서 조건부 GET의 전송량과 Hibernate SQL을 측정한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("cloud")
@EnabledIfEnvironmentVariable(named = "CSFORGE_HTTP_CACHE_PROBE", matches = "1")
class PublicHttpCacheAuditTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_http_cache_audit");
    private static final int RUNS = 5;
    @Autowired CanonicalBootstrapService bootstrap;
    @Autowired EntityManagerFactory entityManagerFactory;
    @Autowired ObjectMapper mapper;
    @Value("${local.server.port}") int port;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
        registry.add("spring.security.oauth2.client.registration.google.client-id", () -> "test-client");
        registry.add("spring.security.oauth2.client.registration.google.client-secret", () -> "test-secret");
        registry.add("csforge.security.allowed-email", () -> "test-owner@example.org");
    }

    @Test
    void measuresFullAndConditionalResponsesOnTheSameCanonicalData() throws Exception {
        String sourceSha = System.getenv("CSFORGE_BUILD_SHA");
        assertTrue(sourceSha != null && sourceSha.matches("[a-f0-9]{40}"), "Set CSFORGE_BUILD_SHA to the measured source SHA");
        assertTrue(bootstrap.bootstrap().success());
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        var rows = new ArrayList<String>();
        try (var client = HttpClient.newHttpClient()) {
            var fixture = client.send(get("/api/public/concepts?area=java&page=0&size=1", null),
                    HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(200, fixture.statusCode());
            var first = mapper.readTree(fixture.body()).path("items").get(0);
            String conceptPath = "/api/public/concepts/" + first.path("id").asLong();
            for (String path : List.of("/api/public/learning-areas", "/api/public/learning-areas/java", conceptPath)) {
                var primer = client.send(get(path, null), HttpResponse.BodyHandlers.ofByteArray());
                assertEquals(200, primer.statusCode());
                String validator = primer.headers().firstValue("ETag").orElse(null);
                String conditionalTag = validator == null ? "W/\"unmatched-baseline\"" : validator;
                for (int iteration = 1; iteration <= RUNS; iteration++) {
                    rows.add(mapper.writeValueAsString(measure(client, statistics, sourceSha, path,
                            null, iteration, 200)));
                    rows.add(mapper.writeValueAsString(measure(client, statistics, sourceSha, path,
                            conditionalTag, iteration, validator == null ? 200 : 304)));
                }
            }
        }
        Path report = Path.of("build/reports/http-cache-origin.jsonl");
        Files.createDirectories(report.getParent());
        Files.write(report, rows, StandardCharsets.UTF_8);
        String browserScript = System.getenv("CSFORGE_HTTP_CACHE_BROWSER_SCRIPT");
        if (browserScript != null) {
            var browser = new ProcessBuilder("node", browserScript, "http://127.0.0.1:" + port)
                    .inheritIO().start();
            assertEquals(0, browser.waitFor(), "Chromium cache probe failed");
        }
    }

    private Sample measure(HttpClient client, Statistics statistics, String sourceSha, String route,
            String validator, int iteration, int expectedStatus) throws Exception {
        long before = statistics.getPrepareStatementCount();
        long started = System.nanoTime();
        var response = client.send(get(route, validator), HttpResponse.BodyHandlers.ofByteArray());
        double elapsedMs = (System.nanoTime() - started) / 1_000_000.0;
        long sql = statistics.getPrepareStatementCount() - before;
        assertEquals(expectedStatus, response.statusCode());
        if (response.statusCode() == 304) {
            assertEquals(0, response.body().length);
        }
        var headers = response.headers();
        return new Sample(sourceSha, route, validator == null ? "full" : "conditional", iteration,
                response.statusCode(), sql, response.body().length, elapsedMs,
                headers.firstValue("cache-control").orElse(null), headers.firstValue("etag").orElse(null),
                headers.allValues("vary"), headers.allValues("set-cookie").stream()
                        .map(cookie -> cookie.split("=", 2)[0]).toList());
    }

    private HttpRequest get(String path, String validator) {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Accept", "application/json").header("Accept-Encoding", "identity");
        if (validator != null) {
            builder.header("If-None-Match", validator);
        }
        return builder.GET().build();
    }

    private record Sample(String sourceSha, String route, String request, int iteration, int status,
            long hibernateSql, int bodyBytes, double elapsedMs, String cacheControl, String etag,
            List<String> vary, List<String> cookieNames) {
    }
}
