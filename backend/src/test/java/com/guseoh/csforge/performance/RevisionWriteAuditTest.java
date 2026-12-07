package com.guseoh.csforge.performance;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import com.guseoh.csforge.importcontent.application.CanonicalBootstrapService;
import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import tools.jackson.databind.ObjectMapper;

/** 격리 DB에서 canonical 쓰기의 Revision trigger 비용 및 공통 행 lock을 비교한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@EnabledIfEnvironmentVariable(named = "CSFORGE_REVISION_WRITE_PROBE", matches = "1")
class RevisionWriteAuditTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_revision_write_audit");

    @Autowired CanonicalBootstrapService bootstrap;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
    }

    @Test
    @Timeout(value = 25, unit = TimeUnit.MINUTES)
    void measuresRevisionWriteAndLockCosts() throws Exception {
        String sha = System.getenv("CSFORGE_BUILD_SHA");
        assertTrue(sha != null && sha.matches("[a-f0-9]{40}"));
        assertEquals("csforge_revision_write_audit", POSTGRES.getDatabaseName());
        assertTrue(bootstrap.bootstrap().success());
        assertTrue(jdbc.queryForObject("select count(*) from concept", Long.class) >= 200);
        var rows = new ArrayList<String>();
        try {
            // Use equal-length alternating suffixes so rows change on every measured statement.
            jdbc.update("update concept set title = title || ' A' where id in (select id from concept order by id limit 200)");
            int block = 0;
            for (boolean enabled : List.of(true, false, false, true)) {
                block++;
                toggle(enabled);
                for (int batch : List.of(1, 50, 200)) {
                    for (int iteration = 0; iteration <= 5; iteration++) {
                        long beforeRevision = revision();
                        String beforeWal = wal();
                        long start = System.nanoTime();
                        int count = jdbc.update("""
                                update concept set title = left(title, length(title) - 1)
                                    || case when right(title, 1) = 'A' then 'B' else 'A' end
                                where id in (select id from concept order by id limit ?)
                                """, batch);
                        double ms = (System.nanoTime() - start) / 1_000_000.0;
                        long bytes = walBytes(beforeWal);
                        long delta = revision() - beforeRevision;
                        assertEquals(batch, count);
                        assertEquals(enabled ? batch : 0L, delta);
                        if (iteration > 0) rows.add(json.writeValueAsString(Map.of(
                                "sha", sha, "kind", "batch", "block", block, "trigger", enabled,
                                "batch", batch, "iteration", iteration, "ms", ms,
                                "walBytes", bytes, "revisionDelta", delta)));
                    }
                }
            }

            // Restore original canonical content before the actual bootstrap comparison.
            toggle(true);
            assertTrue(bootstrap.bootstrap().success());
            block = 0;
            for (boolean enabled : List.of(true, false, false, true)) {
                block++;
                toggle(true);
                assertEquals(50, jdbc.update("update concept set title = title || ' [phase6]' "
                        + "where id in (select id from concept order by id limit 50)"));
                toggle(enabled);
                long beforeRevision = revision();
                String beforeWal = wal();
                long start = System.nanoTime();
                assertTrue(bootstrap.bootstrap().success());
                double ms = (System.nanoTime() - start) / 1_000_000.0;
                long bytes = walBytes(beforeWal);
                long delta = revision() - beforeRevision;
                assertEquals(0L, jdbc.queryForObject("select count(*) from concept where title like '% [phase6]'", Long.class));
                if (enabled) assertTrue(delta >= 50);
                rows.add(json.writeValueAsString(Map.of("sha", sha, "kind", "bootstrap",
                        "block", block, "trigger", enabled, "changedConcepts", 50,
                        "ms", ms, "walBytes", bytes, "revisionDelta", delta)));
            }

            for (boolean enabled : List.of(false, true)) {
                toggle(enabled);
                rows.add(json.writeValueAsString(lockSample(sha, enabled)));
            }
        } finally {
            toggle(true);
            jdbc.update("update public_content_revision set generation = gen_random_uuid() where id = 1");
        }
        Path report = Path.of("build/reports/revision-write-audit.jsonl");
        Files.createDirectories(report.getParent());
        Files.write(report, rows);
    }

    private void toggle(boolean enabled) {
        jdbc.execute("alter table concept " + (enabled ? "enable" : "disable") + " trigger concept_public_revision_update");
    }

    private long revision() {
        return jdbc.queryForObject("select revision from public_content_revision where id = 1", Long.class);
    }

    private String wal() {
        return jdbc.queryForObject("select pg_current_wal_insert_lsn()::text", String.class);
    }

    private long walBytes(String before) {
        return jdbc.queryForObject("select pg_wal_lsn_diff(pg_current_wal_insert_lsn(), cast(? as pg_lsn))::bigint",
                Long.class, before);
    }

    private Connection connection() throws Exception {
        return DriverManager.getConnection(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    private Map<String, Object> lockSample(String sha, boolean enabled) throws Exception {
        var ids = jdbc.queryForList("select id from concept order by id limit 2", Long.class);
        try (var first = connection(); var second = connection()) {
            first.setAutoCommit(false);
            int secondPid;
            try (var statement = second.createStatement()) {
                statement.execute("set statement_timeout = '8s'");
                try (var rs = statement.executeQuery("select pg_backend_pid()")) {
                    assertTrue(rs.next());
                    secondPid = rs.getInt(1);
                }
            }
            try (var update = first.prepareStatement("update concept set title = title || ' L' where id = ?")) {
                update.setLong(1, ids.get(0));
                assertEquals(1, update.executeUpdate());
            }
            try (var executor = Executors.newSingleThreadExecutor()) {
                var future = executor.submit(() -> {
                    long start = System.nanoTime();
                    try (var update = second.prepareStatement("update concept set title = title || ' L' where id = ?")) {
                        update.setLong(1, ids.get(1));
                        assertEquals(1, update.executeUpdate());
                    }
                    return (System.nanoTime() - start) / 1_000_000.0;
                });
                boolean blocked = false;
                try {
                    long deadline = System.nanoTime() + Duration.ofSeconds(3).toNanos();
                    while (!future.isDone() && System.nanoTime() < deadline) {
                        blocked = jdbc.queryForObject("select cardinality(pg_blocking_pids(?)) > 0",
                                Boolean.class, secondPid);
                        if (blocked) break;
                        Thread.sleep(20);
                    }
                    assertEquals(enabled, blocked);
                    if (!enabled) assertTrue(future.isDone(), "disjoint update should finish without revision lock");
                } finally {
                    first.rollback();
                }
                double ms = future.get(10, TimeUnit.SECONDS);
                return Map.of("sha", sha, "kind", "lock", "trigger", enabled, "blocked", blocked, "secondMs", ms);
            } finally {
                first.rollback();
            }
        }
    }
}
