package com.guseoh.csforge.publiccontent.infrastructure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
class PublicContentRevisionMigrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_revision_migration");

    @Test
    void addsTheRevisionWithoutRewritingExistingContentOrLearningHistory() {
        var dataSource = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(dataSource).target("21").load().migrate();
        var jdbc = new JdbcTemplate(dataSource);
        long topic = jdbc.queryForObject("""
                insert into topic(learning_area_id, content_key, slug, title)
                values ((select id from learning_area where slug = 'java'), 'fixture.topic', 'fixture', 'Fixture')
                returning id
                """, Long.class);
        long concept = jdbc.queryForObject("""
                insert into concept(topic_id, content_key, slug, title, content_markdown, level, status)
                values (?, 'fixture.concept', 'fixture', 'Before migration', 'body', 1, 'PUBLISHED')
                returning id
                """, Long.class, topic);
        jdbc.update("insert into personal_note(concept_id, content) values (?, 'private fixture')", concept);
        var canonicalBefore = jdbc.queryForMap("select * from concept where id = ?", concept);
        var noteBefore = jdbc.queryForMap("select * from personal_note where concept_id = ?", concept);

        Flyway.configure().dataSource(dataSource).load().migrate();

        assertEquals(canonicalBefore, jdbc.queryForMap("select * from concept where id = ?", concept));
        assertEquals(noteBefore, jdbc.queryForMap("select * from personal_note where concept_id = ?", concept));
        var initial = jdbc.queryForMap("select generation, revision from public_content_revision where id = 1");
        assertEquals(0L, initial.get("revision"));
        jdbc.update("update concept set updated_at = clock_timestamp(), title = title where id = ?", concept);
        jdbc.update("update personal_note set content = 'edited private fixture' where concept_id = ?", concept);
        assertEquals(initial, jdbc.queryForMap("select generation, revision from public_content_revision where id = 1"));
        jdbc.update("update concept set title = 'After migration' where id = ?", concept);
        assertEquals(1L, jdbc.queryForObject("select revision from public_content_revision where id = 1", Long.class));
        jdbc.update("update public_content_revision set generation = gen_random_uuid() where id = 1");
        assertNotEquals(initial.get("generation"),
                jdbc.queryForObject("select generation from public_content_revision where id = 1", java.util.UUID.class));
    }
}
