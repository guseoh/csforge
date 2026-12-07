package com.guseoh.csforge.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Objects;
import java.util.concurrent.TimeUnit;

import com.guseoh.csforge.importcontent.application.CanonicalBootstrapService;
import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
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

/** 실제 공통 Spring 원본에서 두 CSR 빌드의 cold/warm Reader를 비교한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("cloud")
@EnabledIfEnvironmentVariable(named = "CSFORGE_READER_BENCHMARK", matches = "1")
class FinalReaderAuditTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_final_reader_audit");

    @Autowired CanonicalBootstrapService bootstrap;
    @Autowired JdbcTemplate jdbc;
    @Autowired SessionRepository<?> sessions;
    @Value("${local.server.port}") int port;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
        registry.add("spring.security.oauth2.client.registration.google.client-id", () -> "test-client");
        registry.add("spring.security.oauth2.client.registration.google.client-secret", () -> "test-secret");
        registry.add("csforge.security.allowed-email", () -> "owner@example.com");
    }

    @Test
    @Timeout(value = 15, unit = TimeUnit.MINUTES)
    void measuresPinnedReaderBuilds() throws Exception {
        assertTrue(bootstrap.bootstrap().success());
        long id = jdbc.queryForObject("select id from concept where content_key = ?",
                Long.class, "java.core.language-types.pass-by-value");
        jdbc.update("insert into personal_note(concept_id, content) values (?, 'phase6-private-fixture')", id);
        Path report = Path.of("build/reports/final-reader").toAbsolutePath();
        Files.createDirectories(report);
        var process = new ProcessBuilder("node", Objects.requireNonNull(System.getenv("CSFORGE_READER_SCRIPT")),
                "http://127.0.0.1:" + port, Long.toString(id), report.toString(),
                Objects.requireNonNull(System.getenv("CSFORGE_BASE_DIST")),
                Objects.requireNonNull(System.getenv("CSFORGE_FINAL_DIST"))).inheritIO();
        process.environment().put("CSFORGE_READER_OWNER_COOKIE", CloudPublicCacheTransportIntegrationTest.storeOwnerCookie(sessions));
        var browser = process.start();
        try {
            assertTrue(browser.waitFor(12, TimeUnit.MINUTES), "reader browser deadline exceeded");
            assertEquals(0, browser.exitValue());
        } finally {
            if (browser.isAlive()) browser.destroyForcibly();
        }
    }
}
