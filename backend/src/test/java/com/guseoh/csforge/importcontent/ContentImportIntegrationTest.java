package com.guseoh.csforge.importcontent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import com.guseoh.csforge.publiccontent.application.PublicLearningQueryService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** PostgreSQL에서 preview, atomic apply, 재import 계약을 검증한다. */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ContentImportIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_import_test");
    private static final HttpClient HTTP = HttpClient.newHttpClient();
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper objectMapper;
    @Autowired PublicLearningQueryService publicLearning;
    @Autowired PlatformTransactionManager transactions;
    @Value("${local.server.port}") int port;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
    }

    @BeforeEach
    void cleanCanonicalContent() {
        jdbc.execute("drop trigger if exists test_import_failure_trigger on topic");
        jdbc.execute("drop function if exists test_import_failure()");
        jdbc.update("delete from review_history"); jdbc.update("delete from review_schedule"); jdbc.update("delete from wrong_note");
        jdbc.update("delete from attempt"); jdbc.update("delete from quiz_question"); jdbc.update("delete from quiz_session");
        jdbc.update("delete from concept_view_history");
        jdbc.update("delete from question_concept"); jdbc.update("delete from question_answer"); jdbc.update("delete from question_choice");
        jdbc.update("delete from question"); jdbc.update("delete from concept_reference"); jdbc.update("delete from personal_note");
        jdbc.update("delete from concept_progress"); jdbc.update("delete from concept"); jdbc.update("delete from reference"); jdbc.update("delete from topic");
    }

    @Test
    void previewApplyAndIdenticalReimportAreDeterministic() throws Exception {
        long originalRevision = revision();
        List<Part> parts = sampleParts();
        JsonNode preview = json(post("/api/imports/preview", parts, null));
        assertEquals(200, preview.get("status").asInt());
        JsonNode body = preview.get("body");
        assertEquals(3, body.get("totals").get("created").asInt());
        assertEquals(0, jdbc.queryForObject("select count(*) from topic", Integer.class));
        assertEquals(originalRevision, revision());
        JsonNode applied = json(post("/api/imports/apply", parts, body.get("previewDigest").asText()));
        assertEquals(200, applied.get("status").asInt());
        assertEquals(1, jdbc.queryForObject("select count(*) from topic", Integer.class));
        long appliedRevision = revision();
        assertTrue(appliedRevision > originalRevision);
        long topicId = jdbc.queryForObject("select id from topic where content_key = 'test.topic'", Long.class);
        String createdAt = jdbc.queryForObject("select created_at::text from topic where content_key = 'test.topic'", String.class);
        String updatedAt = jdbc.queryForObject("select updated_at::text from topic where content_key = 'test.topic'", String.class);
        JsonNode secondPreview = json(post("/api/imports/preview", parts, null)).get("body");
        assertEquals(3, secondPreview.get("totals").get("unchanged").asInt());
        assertTrue(secondPreview.get("canApply").asBoolean());
        post("/api/imports/apply", parts, secondPreview.get("previewDigest").asText());
        assertEquals(topicId, jdbc.queryForObject("select id from topic where content_key = 'test.topic'", Long.class));
        assertEquals(createdAt, jdbc.queryForObject("select created_at::text from topic where content_key = 'test.topic'", String.class));
        assertEquals(updatedAt, jdbc.queryForObject("select updated_at::text from topic where content_key = 'test.topic'", String.class));
        assertEquals(appliedRevision, revision());
    }

    @Test
    void validatesVisualizationBeforeApplyAndPreservesItsCanonicalPayload() throws Exception {
        String payload = """
                {"version":1,"type":"min-heap","title":"최소 힙","description":"부모 값은 자식 이하입니다.","initialValues":[30,10,20]}
                """.strip();
        List<Part> base = sampleParts();
        String source = base.get(1).content() + "\n```csforge-viz\n" + payload + "\n```\n";
        List<Part> valid = List.of(base.getFirst(), new Part("concept.md", "text/markdown", source), base.get(2));
        JsonNode preview = json(post("/api/imports/preview", valid, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(200, post("/api/imports/apply", valid, preview.get("previewDigest").asText()).statusCode());

        JsonNode list = json(get("/api/public/concepts?area=java&page=0&size=10&sort=CURRICULUM")).get("body");
        long id = list.get("items").get(0).get("id").asLong();
        String stored = json(get("/api/public/concepts/" + id)).get("body").get("contentMarkdown").asText();
        assertTrue(stored.contains(payload));
        JsonNode repeated = json(post("/api/imports/preview", valid, null)).get("body");
        assertEquals(3, repeated.get("totals").get("unchanged").asInt());

        List<Part> invalid = List.of(base.getFirst(), new Part("concept.md", "text/markdown", source.replace("\"version\":1", "\"version\":99")), base.get(2));
        JsonNode rejected = json(post("/api/imports/preview", invalid, null)).get("body");
        assertFalse(rejected.get("canApply").asBoolean());
        assertTrue(rejected.get("items").toString().contains("contentMarkdown.visualizations[0]"));
        assertNotEquals(200, post("/api/imports/apply", invalid, rejected.get("previewDigest").asText()).statusCode());
        assertEquals(stored, json(get("/api/public/concepts/" + id)).get("body").get("contentMarkdown").asText());
    }

    @Test
    void preservesIndentedLiteralsAndValidListFencesAcrossImportAndReimport() throws Exception {
        List<Part> base = sampleParts();
        String literal = "\n    ```csforge-viz\n    {}\n    ```\n";
        String payload = "{\"version\":1,\"type\":\"min-heap\",\"title\":\"힙\",\"description\":\"최소 힙\",\"initialValues\":[30,10,20]}";
        String listFence = "\n- 목록\n\n    ```csforge-viz\n    " + payload + "\n    ```\n";
        for (String suffix : List.of(literal, listFence)) {
            String source = base.get(1).content() + suffix;
            List<Part> parts = List.of(base.getFirst(), new Part("concept.md", "text/markdown", source), base.get(2));
            JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");
            assertTrue(preview.get("canApply").asBoolean());
            assertEquals(200, post("/api/imports/apply", parts, preview.get("previewDigest").asText()).statusCode());
            JsonNode repeated = json(post("/api/imports/preview", parts, null)).get("body");
            assertEquals(3, repeated.get("totals").get("unchanged").asInt());
        }
        JsonNode list = json(get("/api/public/concepts?area=java&page=0&size=10&sort=CURRICULUM")).get("body");
        long id = list.get("items").get(0).get("id").asLong();
        String stored = json(get("/api/public/concepts/" + id)).get("body").get("contentMarkdown").asText();
        assertTrue(stored.contains(listFence.stripTrailing()));
        List<Part> invalid = List.of(base.getFirst(), new Part("concept.md", "text/markdown",
                base.get(1).content() + listFence.replace(payload, "{}")), base.get(2));
        JsonNode rejected = json(post("/api/imports/preview", invalid, null)).get("body");
        assertFalse(rejected.get("canApply").asBoolean());
        assertNotEquals(200, post("/api/imports/apply", invalid, rejected.get("previewDigest").asText()).statusCode());
        assertEquals(stored, json(get("/api/public/concepts/" + id)).get("body").get("contentMarkdown").asText());
    }

    @Test
    void publishedMultipleChoiceRequiresEveryRationaleButDraftAllowsIncompleteAuthoring() throws Exception {
        List<Part> base = sampleParts();
        String published = base.get(2).content();
        String missing = published.replace(",\"rationaleMarkdown\":\"Why no\"", "");
        String blank = published.replace("\"rationaleMarkdown\":\"Why no\"",
                "\"rationaleMarkdown\":\"  \"");
        assertNotEquals(published, missing);
        assertNotEquals(published, blank);

        for (String invalid : List.of(missing, blank)) {
            List<Part> parts = List.of(base.get(0), base.get(1), new Part("question.json", "application/json", invalid));
            JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");

            assertFalse(preview.get("canApply").asBoolean());
            assertEquals("ERROR", preview.get("items").get(2).get("classification").asText());
            assertTrue(preview.get("items").get(2).get("errors").toString().contains("choices[1].rationaleMarkdown"));
        }

        String draft = missing.replace("\"status\":\"PUBLISHED\"", "\"status\":\"DRAFT\"");
        List<Part> draftParts = List.of(base.get(0), base.get(1), new Part("question.json", "application/json", draft));
        JsonNode preview = json(post("/api/imports/preview", draftParts, null)).get("body");

        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(200, post("/api/imports/apply", draftParts, preview.get("previewDigest").asText()).statusCode());
        assertEquals("DRAFT", jdbc.queryForObject(
                "select status from question where content_key = 'test.q1'", String.class));
    }

    @Test
    void stalePreviewIsRejectedBeforeAnyMutation() throws Exception {
        List<Part> parts = sampleParts();
        JsonNode initial = json(post("/api/imports/preview", parts, null)).get("body");
        post("/api/imports/apply", parts, initial.get("previewDigest").asText());
        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");
        jdbc.update("update topic set title = 'Concurrent change' where content_key = 'test.topic'");
        JsonNode response = json(post("/api/imports/apply", parts, preview.get("previewDigest").asText()));
        assertEquals(409, response.get("status").asInt());
        assertEquals("IMPORT_PREVIEW_STALE", response.get("body").get("code").asText());
        assertEquals("Concurrent change", jdbc.queryForObject("select title from topic where content_key = 'test.topic'", String.class));
    }

    @Test
    void attemptCreatedAfterPreviewMakesStructuralApplyStale() throws Exception {
        List<Part> base = sampleParts();
        JsonNode initial = json(post("/api/imports/preview", base, null)).get("body");
        post("/api/imports/apply", base, initial.get("previewDigest").asText());
        List<Part> changed = List.of(base.get(0), base.get(1),
                new Part("question.json", "application/json", "{\"kind\":\"question\",\"contentKey\":\"test.q1\",\"promptMarkdown\":\"Choose\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\",\"status\":\"PUBLISHED\",\"conceptKeys\":[\"test.concept\"],\"choices\":[{\"key\":\"A\",\"content\":\"changed\",\"rationaleMarkdown\":\"Why changed\",\"displayOrder\":0},{\"key\":\"C\",\"content\":\"new\",\"rationaleMarkdown\":\"Why new\",\"displayOrder\":1}],\"correctChoiceKey\":\"A\"}"));
        JsonNode preview = json(post("/api/imports/preview", changed, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean());
        long questionId = jdbc.queryForObject("select id from question where content_key = 'test.q1'", Long.class);
        long sessionId = jdbc.queryForObject("insert into quiz_session (started_at, source) values (current_timestamp, 'STANDARD') returning id", Long.class);
        jdbc.update("insert into attempt (quiz_session_id, question_id) values (?, ?)", sessionId, questionId);

        JsonNode afterAttemptPreview = json(post("/api/imports/preview", changed, null)).get("body");
        JsonNode response = json(post("/api/imports/apply", changed, preview.get("previewDigest").asText()));

        assertFalse(afterAttemptPreview.get("canApply").asBoolean());
        assertEquals(409, response.get("status").asInt());
        assertEquals("IMPORT_PREVIEW_STALE", response.get("body").get("code").asText());
        assertEquals("yes", jdbc.queryForObject("select content_markdown from question_choice where question_id = ? and choice_key = 'A'", String.class, questionId));
    }

    @Test
    void attemptedMultipleChoiceAllowsCorrectAnswerCorrectionWhenChoicesStayStable() throws Exception {
        List<Part> base = sampleParts();
        JsonNode initial = json(post("/api/imports/preview", base, null)).get("body");
        post("/api/imports/apply", base, initial.get("previewDigest").asText());

        long questionId = jdbc.queryForObject("select id from question where content_key = 'test.q1'", Long.class);
        long selectedChoiceId = jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'A'",
                Long.class,
                questionId);
        long otherChoiceId = jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'B'",
                Long.class,
                questionId);
        long sessionId = jdbc.queryForObject(
                "insert into quiz_session (started_at, source) values (current_timestamp, 'STANDARD') returning id",
                Long.class);
        long attemptId = jdbc.queryForObject(
                "insert into attempt (quiz_session_id, question_id, selected_choice_id, grading_status, correct, answered_at, graded_at) "
                        + "values (?, ?, ?, 'GRADED', true, current_timestamp, current_timestamp) returning id",
                Long.class,
                sessionId,
                questionId,
                selectedChoiceId);

        String correctedQuestion = "{\"kind\":\"question\",\"contentKey\":\"test.q1\",\"promptMarkdown\":\"Choose\","
                + "\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\",\"status\":\"PUBLISHED\","
                + "\"conceptKeys\":[\"test.concept\"],"
                + "\"choices\":[{\"key\":\"A\",\"content\":\"updated yes\",\"rationaleMarkdown\":\"Why updated yes\",\"displayOrder\":1},"
                + "{\"key\":\"B\",\"content\":\"updated no\",\"rationaleMarkdown\":\"Why updated no\",\"displayOrder\":0}],\"correctChoiceKey\":\"B\"}";
        List<Part> corrected = List.of(
                base.get(0),
                base.get(1),
                new Part("question.json", "application/json", correctedQuestion));

        JsonNode preview = json(post("/api/imports/preview", corrected, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(1, preview.get("totals").get("updated").asInt());

        JsonNode applied = json(post("/api/imports/apply", corrected, preview.get("previewDigest").asText()));
        assertEquals(200, applied.get("status").asInt());

        assertEquals(selectedChoiceId, jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'A'",
                Long.class,
                questionId));
        assertEquals(otherChoiceId, jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'B'",
                Long.class,
                questionId));
        assertEquals("updated yes", jdbc.queryForObject(
                "select content_markdown from question_choice where question_id = ? and choice_key = 'A'",
                String.class,
                questionId));
        assertEquals(1, jdbc.queryForObject(
                "select display_order from question_choice where question_id = ? and choice_key = 'A'",
                Integer.class,
                questionId));
        assertEquals(selectedChoiceId, jdbc.queryForObject(
                "select selected_choice_id from attempt where id = ?",
                Long.class,
                attemptId));
        assertEquals("B", jdbc.queryForObject(
                "select qc.choice_key from question_answer qa join question_choice qc on qc.id = qa.choice_id "
                        + "where qa.question_id = ? and qa.answer_kind = 'CORRECT_CHOICE'",
                String.class,
                questionId));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from attempt where question_id = ?",
                Integer.class,
                questionId));
    }

    @Test
    void rationaleOnlyUpdatePreservesChoiceAttemptIdentityAndReimportsUnchanged() throws Exception {
        List<Part> base = sampleParts();
        JsonNode initialPreview = json(post("/api/imports/preview", base, null)).get("body");
        post("/api/imports/apply", base, initialPreview.get("previewDigest").asText());

        long questionId = jdbc.queryForObject("select id from question where content_key = 'test.q1'", Long.class);
        long choiceId = jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'A'",
                Long.class,
                questionId);
        long attemptId = insertAttempt(questionId);
        jdbc.update("update attempt set selected_choice_id = ? where id = ?", choiceId, attemptId);
        long wrongNoteId = jdbc.queryForObject(
                "insert into wrong_note (question_id, status, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_id) "
                        + "values (?, 'ACTIVE', 1, current_timestamp, current_timestamp, ?) returning id",
                Long.class,
                questionId,
                attemptId);
        jdbc.update(
                "insert into review_schedule (question_id, status, stage, due_at, last_processed_attempt_id) "
                        + "values (?, 'SCHEDULED', 1, current_timestamp + interval '1 day', ?)",
                questionId,
                attemptId);
        long reviewHistoryId = jdbc.queryForObject(
                "insert into review_history (question_id, quiz_session_id, attempt_id, result, stage_before, stage_after, reviewed_at, next_due_at) "
                        + "select ?, quiz_session_id, id, 'WRONG', 1, 1, current_timestamp, current_timestamp + interval '1 day' "
                        + "from attempt where id = ? returning id",
                Long.class,
                questionId,
                attemptId);

        List<Part> withRationales = List.of(
                base.get(0),
                base.get(1),
                new Part("question.json", "application/json", "{\"kind\":\"question\",\"contentKey\":\"test.q1\","
                        + "\"promptMarkdown\":\"Choose\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\","
                        + "\"status\":\"PUBLISHED\",\"conceptKeys\":[\"test.concept\"],\"choices\":["
                        + "{\"key\":\"A\",\"content\":\"yes\",\"rationaleMarkdown\":\"A reason\",\"displayOrder\":0},"
                        + "{\"key\":\"B\",\"content\":\"no\",\"rationaleMarkdown\":\"B reason\",\"displayOrder\":1}],"
                        + "\"correctChoiceKey\":\"A\"}"));
        JsonNode rationalePreview = json(post("/api/imports/preview", withRationales, null)).get("body");

        assertEquals(1, rationalePreview.get("totals").get("updated").asInt());
        JsonNode questionPreview = rationalePreview.get("items").get(2);
        assertEquals("UPDATED", questionPreview.get("classification").asText());
        assertTrue(questionPreview.get("diffs").toString().contains("structure"));
        assertTrue(rationalePreview.get("canApply").asBoolean());
        assertEquals(200, json(post("/api/imports/apply", withRationales, rationalePreview.get("previewDigest").asText())).get("status").asInt());

        assertEquals(choiceId, jdbc.queryForObject(
                "select id from question_choice where question_id = ? and choice_key = 'A'",
                Long.class,
                questionId));
        assertEquals("A reason", jdbc.queryForObject(
                "select rationale_markdown from question_choice where question_id = ? and choice_key = 'A'",
                String.class,
                questionId));
        assertEquals(choiceId, jdbc.queryForObject("select selected_choice_id from attempt where id = ?", Long.class, attemptId));
        assertEquals(1, jdbc.queryForObject("select count(*) from attempt where id = ?", Integer.class, attemptId));
        assertEquals(wrongNoteId, jdbc.queryForObject("select id from wrong_note where question_id = ?", Long.class, questionId));
        assertEquals(1, jdbc.queryForObject("select count(*) from review_schedule where question_id = ?", Integer.class, questionId));
        assertEquals(attemptId, jdbc.queryForObject(
                "select last_processed_attempt_id from review_schedule where question_id = ?",
                Long.class,
                questionId));
        assertEquals(reviewHistoryId, jdbc.queryForObject(
                "select id from review_history where question_id = ? and attempt_id = ?",
                Long.class,
                questionId,
                attemptId));

        JsonNode reimportPreview = json(post("/api/imports/preview", withRationales, null)).get("body");
        assertEquals(3, reimportPreview.get("totals").get("unchanged").asInt());
        assertEquals(200, json(post("/api/imports/apply", withRationales, reimportPreview.get("previewDigest").asText())).get("status").asInt());
    }

    @Test
    void anyPreviewErrorBlocksApplyWithoutMutation() throws Exception {
        List<Part> invalid = List.of(
                new Part("new-topic.json", "application/json", "{\"kind\":\"topic\",\"contentKey\":\"new.topic\",\"areaSlug\":\"unknown\",\"slug\":\"new\",\"title\":\"New\"}"),
                new Part("invalid-question.json", "application/json", "{\"kind\":\"question\",\"contentKey\":\"invalid.q\",\"promptMarkdown\":\"P\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\",\"status\":\"DRAFT\",\"conceptKeys\":[\"missing.concept\"],\"choices\":[{\"key\":\"A\",\"content\":\"A\",\"displayOrder\":0}],\"correctChoiceKey\":\"B\"}"));
        JsonNode preview = json(post("/api/imports/preview", invalid, null)).get("body");
        assertFalse(preview.get("canApply").asBoolean());

        JsonNode response = json(post("/api/imports/apply", invalid, preview.get("previewDigest").asText()));

        assertEquals(400, response.get("status").asInt());
        assertEquals(0, jdbc.queryForObject("select count(*) from topic where content_key = 'new.topic'", Integer.class));
    }

    @Test
    void referenceBlankAndItemBatchBoundAreRejectedDuringPreview() throws Exception {
        List<Part> blankReference = List.of(new Part("concept.json", "application/json", "{\"kind\":\"concept\",\"contentKey\":\"blank.ref\",\"topicContentKey\":\"missing.topic\",\"slug\":\"blank\",\"title\":\"Blank\",\"contentMarkdown\":\"Body\",\"level\":1,\"references\":[{\"url\":\"  \",\"title\":\"  \"}]}"));
        assertFalse(json(post("/api/imports/preview", blankReference, null)).get("body").get("canApply").asBoolean());

        StringBuilder array = new StringBuilder("[");
        for (int i = 0; i < 1001; i++) {
            if (i > 0) array.append(',');
            array.append("{\"kind\":\"topic\",\"contentKey\":\"bound.").append(i).append("\",\"areaSlug\":\"java\",\"slug\":\"bound-").append(i).append("\",\"title\":\"Bound\"}");
        }
        array.append(']');
        assertEquals(400, post("/api/imports/preview", List.of(new Part("bound.json", "application/json", array.toString())), null).statusCode());
    }

    @Test
    void multipartEnvelopeAllowsTheFullFileByteLimitWithoutRaisingTheImportLimit() throws Exception {
        List<Part> parts = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            String content = "{\"kind\":\"topic\",\"contentKey\":\"batch.limit." + i
                    + "\",\"areaSlug\":\"java\",\"slug\":\"limit-" + i
                    + "\",\"title\":\"Limit topic " + i + "\"}";
            parts.add(new Part("topic-" + i + ".json", "application/json",
                    content + " ".repeat(2 * 1024 * 1024 - content.length())));
        }

        JsonNode valid = json(post("/api/imports/preview", parts, null));
        assertEquals(200, valid.get("status").asInt());
        assertTrue(valid.get("body").get("canApply").asBoolean());

        List<Part> tooLargeBatch = new ArrayList<>(parts);
        tooLargeBatch.add(new Part("extra.json", "application/json", " "));
        JsonNode overAggregateLimit = json(post("/api/imports/preview", tooLargeBatch, null));
        assertEquals(400, overAggregateLimit.get("status").asInt());
        assertEquals("IMPORT_BOUNDS_EXCEEDED", overAggregateLimit.get("body").get("code").asText());

        String oversizedFile = " ".repeat(2 * 1024 * 1024 + 1);
        JsonNode overPerFileLimit = json(post("/api/imports/preview",
                List.of(new Part("oversized.json", "application/json", oversizedFile)), null));
        assertEquals(400, overPerFileLimit.get("status").asInt());
        assertEquals("IMPORT_BOUNDS_EXCEEDED", overPerFileLimit.get("body").get("code").asText());
        assertEquals("Uploaded file exceeds the configured size limit",
                overPerFileLimit.get("body").get("message").asText());
    }

    @Test
    void declaredMaximumFileBatchCanBeAppliedWithPreviewDigest() throws Exception {
        List<Part> parts = new ArrayList<>();
        for (int i = 0; i < 100; i++) {
            parts.add(new Part(
                    "topic-" + i + ".json",
                    "application/json",
                    "{\"kind\":\"topic\",\"contentKey\":\"batch.topic." + i
                            + "\",\"areaSlug\":\"java\",\"slug\":\"batch-" + i
                            + "\",\"title\":\"Batch topic " + i + "\"}"));
        }

        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");

        assertTrue(preview.get("canApply").asBoolean());
        JsonNode applied = json(post("/api/imports/apply", parts, preview.get("previewDigest").asText()));

        assertEquals(200, applied.get("status").asInt());
        assertEquals(100, jdbc.queryForObject(
                "select count(*) from topic where content_key like 'batch.topic.%'", Integer.class));
    }

    @Test
    void languageTypesPackPreviewUpdateAndExactReimportPreservePersonalHistory() throws Exception {
        List<Part> pack = new ArrayList<>();
        var topics = objectMapper.readTree(Files.readString(Path.of("../content/java/topics.json")));
        for (var topic : topics) {
            if (topic.get("contentKey").asText().equals("java.core.language-types")) {
                pack.add(new Part("topic.json", "application/json", topic.toString()));
            }
        }
        try (var paths = Files.list(Path.of("../content/java/language-types"))) {
            for (Path path : paths.sorted().toList()) {
                pack.add(new Part(path.getFileName().toString(), path.toString().endsWith(".md") ? "text/markdown" : "application/json", Files.readString(path)));
            }
        }
        int packConcepts = conceptCount(pack);
        int packQuestions = questionCount(pack);
        assertEquals(2 + packConcepts, pack.size());
        // Seed the same canonical identities with older bodies, then exercise real UPDATE paths.
        List<Part> older = new ArrayList<>(pack.stream().map(part -> part.type().equals("text/markdown")
                ? new Part(part.name(), part.type(), part.content().split("\\r?\\n---\\r?\\n", 2)[0] + "\n---\n# 이전 본문\n")
                : part).toList());
        String correctedQuestionKey = "java.core.language-types.primitive-reference-values.q1";
        for (int i = 0; i < older.size(); i++) {
            Part part = older.get(i);
            if (!part.name().equals("questions.json")) continue;
            var questions = objectMapper.readTree(part.content());
            for (var question : questions) {
                if (question.get("contentKey").asText().equals(correctedQuestionKey)) {
                    ((ObjectNode) question).put("promptMarkdown", "다음 코드에서 마지막 표현식의 평가 결과는 무엇인가요?\n\n```java\nString a = new String(\"cs\");\nString b = a;\n\na == b\n```");
                    ((ObjectNode) question).put("explanationMarkdown", "`new String(\"cs\")`로 만든 객체의 참조 값이 먼저 `a`에 저장되고, `b = a`에서 **그 참조 값이 `b`에 복사**됩니다. 따라서 두 변수는 같은 `String` 객체를 가리키고 참조 동일성을 비교하는 `a == b`는 `true`입니다. `b = a`는 `String` 객체를 한 번 더 복제하는 코드가 아닙니다.");
                    for (var choice : question.get("choices")) {
                        if (choice.get("key").asText().equals("C")) {
                            ((ObjectNode) choice).put("rationaleMarkdown", "`String` 참조값을 다른 `String` 변수에 대입하는 것은 허용된다.");
                        }
                    }
                }
            }
            older.set(i, new Part(part.name(), part.type(), questions.toString()));
        }
        JsonNode initial = json(post("/api/imports/preview", older, null)).get("body");
        assertEquals(0, initial.get("totals").get("errors").asInt(), initial::toString);
        assertEquals(200, post("/api/imports/apply", older, initial.get("previewDigest").asText()).statusCode());
        assertEquals(packConcepts, jdbc.queryForObject("select count(*) from concept", Integer.class));
        assertEquals(packQuestions, jdbc.queryForObject("select count(*) from question", Integer.class));
        List<Map<String, Object>> identities = jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id");
        List<Map<String, Object>> links = jdbc.queryForList("select * from question_concept order by question_id, concept_id");
        long correctedQuestionId = jdbc.queryForObject("select id from question where content_key = ?", Long.class, correctedQuestionKey);
        List<Map<String, Object>> choices = jdbc.queryForList("select id, choice_key, display_order from question_choice where question_id = ? order by id", correctedQuestionId);
        for (var concept : identities) {
            long conceptId = ((Number) concept.get("id")).longValue();
            jdbc.update("insert into concept_progress (concept_id, status, bookmarked) values (?, 'LEARNING', true)", conceptId);
            jdbc.update("insert into personal_note (concept_id, content) values (?, ?)", conceptId, "보존할 노트: " + concept.get("content_key"));
            long questionId = jdbc.queryForObject("select id from question where content_key = ?", Long.class, concept.get("content_key") + ".q1");
            long attemptId = insertAttempt(questionId);
            jdbc.update("insert into quiz_question (quiz_session_id, question_id, position) select quiz_session_id, question_id, 0 from attempt where id = ?", attemptId);
            jdbc.update("insert into wrong_note (question_id, status, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_id) values (?, 'ACTIVE', 1, current_timestamp, current_timestamp, ?)", questionId, attemptId);
            jdbc.update("insert into review_schedule (question_id, status, stage, due_at, last_processed_attempt_id) values (?, 'SCHEDULED', 1, current_timestamp + interval '1 day', ?)", questionId, attemptId);
            jdbc.update("insert into review_history (question_id, quiz_session_id, attempt_id, result, stage_before, stage_after, reviewed_at, next_due_at) select question_id, quiz_session_id, id, 'WRONG', 1, 1, current_timestamp, current_timestamp + interval '1 day' from attempt where id = ?", attemptId);
        }
        jdbc.update("update attempt set selected_choice_id = (select id from question_choice where question_id = ? and choice_key = 'B') where question_id = ?", correctedQuestionId, correctedQuestionId);
        Map<String, List<Map<String, Object>>> before = personalHistorySnapshot();
        JsonNode preview = json(post("/api/imports/preview", pack, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean(), preview::toString);
        assertEquals(0, preview.get("totals").get("errors").asInt());
        // 모든 Concept 본문과 수정한 Question 1개가 갱신된다.
        assertEquals(packConcepts + 1, preview.get("totals").get("updated").asInt());
        assertEquals(200, post("/api/imports/apply", pack, preview.get("previewDigest").asText()).statusCode());
        assertEquals(before, personalHistorySnapshot());
        assertEquals(identities, jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id"));
        assertEquals(links, jdbc.queryForList("select * from question_concept order by question_id, concept_id"));
        assertEquals(choices, jdbc.queryForList("select id, choice_key, display_order from question_choice where question_id = ? order by id", correctedQuestionId));
        assertTrue(jdbc.queryForObject("select prompt_markdown from question where id = ?", String.class, correctedQuestionId).contains("System.out.println(a == b);"));
        JsonNode repeated = json(post("/api/imports/preview", pack, null)).get("body");
        assertEquals(1 + packConcepts + packQuestions, repeated.get("totals").get("unchanged").asInt(), repeated::toString);
        assertEquals(0, repeated.get("totals").get("updated").asInt());
        assertEquals(0, repeated.get("totals").get("created").asInt());
        assertEquals(0, repeated.get("totals").get("errors").asInt());
        assertEquals(200, post("/api/imports/apply", pack, repeated.get("previewDigest").asText()).statusCode());
        assertEquals(before, personalHistorySnapshot());
    }

    @Test
    void objectModelPackPreviewUpdateAndReimportPreserveIdentitiesAndPersonalHistory() throws Exception {
        List<Part> pack = new ArrayList<>();
        for (var topic : objectMapper.readTree(Files.readString(Path.of("../content/java/topics.json")))) {
            if (topic.get("contentKey").asText().equals("java.core.object-model")) pack.add(new Part("topic.json", "application/json", topic.toString()));
        }
        try (var paths = Files.list(Path.of("../content/java/object-model"))) {
            for (Path path : paths.sorted().toList()) pack.add(new Part(path.getFileName().toString(), path.toString().endsWith(".md") ? "text/markdown" : "application/json", Files.readString(path)));
        }
        int packConcepts = conceptCount(pack);
        int packQuestions = questionCount(pack);
        assertEquals(2 + packConcepts, pack.size());
        List<Part> older = new ArrayList<>();
        for (Part part : pack) {
            if (part.type().equals("text/markdown")) {
                older.add(new Part(part.name(), part.type(), part.content().split("\\r?\\n---\\r?\\n", 2)[0] + "\n---\n# 이전 본문\n"));
            } else if (part.name().equals("questions.json")) {
                var questions = objectMapper.readTree(part.content());
                for (var question : questions) {
                    String key = question.get("contentKey").asText();
                    if (key.endsWith(".overload-vs-override.q4")) {
                        ((ObjectNode) question).put("promptMarkdown", "다음 두 메서드를 한 클래스에 함께 선언할 수 없는 이유는 무엇인가요?\n\n```java\nint parse(String s)\nlong parse(String s)\n```");
                    } else if (key.endsWith(".initialization-order-constructor-chaining.q4")) {
                        ((ObjectNode) question).put("explanationMarkdown", "Java SE 25의 유연한 생성자 본문은 명시적 생성자 호출 앞부분에 일부 문장을 허용한다. 초기 생성 문맥에서는 현재 객체를 읽거나 인스턴스 메서드를 호출하는 등의 동작이 제한되지만, 허용된 형태로 현재 객체의 필드를 초기화하는 것은 가능하다.");
                        for (var choice : question.get("choices")) {
                            if (choice.get("key").asText().equals("C")) ((ObjectNode) choice).put("rationaleMarkdown", "초기 생성 문맥은 상위 클래스 생성 전에 현재 객체가 부적절하게 외부로 노출되거나 미초기화 상태가 사용되는 것을 제한하면서 일부 인자 검사와 직접 필드 대입을 허용한다.");
                        }
                    }
                }
                older.add(new Part(part.name(), part.type(), questions.toString()));
            } else older.add(part);
        }
        JsonNode initial = json(post("/api/imports/preview", older, null)).get("body");
        assertEquals(0, initial.get("totals").get("errors").asInt(), initial::toString);
        assertEquals(200, post("/api/imports/apply", older, initial.get("previewDigest").asText()).statusCode());
        assertEquals(packConcepts, jdbc.queryForObject("select count(*) from concept", Integer.class));
        assertEquals(packQuestions, jdbc.queryForObject("select count(*) from question", Integer.class));
        var concepts = jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id");
        var questions = jdbc.queryForList("select id, content_key, question_type, difficulty, status from question order by id");
        var links = jdbc.queryForList("select * from question_concept order by question_id, concept_id");
        var choices = jdbc.queryForList("select id, question_id, choice_key, display_order from question_choice order by id");
        var answers = jdbc.queryForList("select * from question_answer order by id");
        for (var concept : concepts) {
            long conceptId = ((Number) concept.get("id")).longValue();
            String key = concept.get("content_key").toString();
            String suffix = key.endsWith(".overload-vs-override") || key.endsWith(".initialization-order-constructor-chaining") ? ".q4" : ".q1";
            long questionId = jdbc.queryForObject("select id from question where content_key = ?", Long.class, key + suffix);
            jdbc.update("insert into concept_progress (concept_id, status, bookmarked) values (?, 'LEARNING', true)", conceptId);
            jdbc.update("insert into personal_note (concept_id, content) values (?, ?)", conceptId, "보존할 노트: " + key);
            long attemptId = insertAttempt(questionId);
            if (suffix.equals(".q4")) jdbc.update("update attempt set selected_choice_id = (select id from question_choice where question_id = ? and choice_key = 'A') where id = ?", questionId, attemptId);
            jdbc.update("insert into quiz_question (quiz_session_id, question_id, position) select quiz_session_id, question_id, 0 from attempt where id = ?", attemptId);
            jdbc.update("insert into wrong_note (question_id, status, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_id) values (?, 'ACTIVE', 1, current_timestamp, current_timestamp, ?)", questionId, attemptId);
            jdbc.update("insert into review_schedule (question_id, status, stage, due_at, last_processed_attempt_id) values (?, 'SCHEDULED', 1, current_timestamp + interval '1 day', ?)", questionId, attemptId);
            jdbc.update("insert into review_history (question_id, quiz_session_id, attempt_id, result, stage_before, stage_after, reviewed_at, next_due_at) select question_id, quiz_session_id, id, 'WRONG', 1, 1, current_timestamp, current_timestamp + interval '1 day' from attempt where id = ?", attemptId);
        }
        var history = personalHistorySnapshot();
        JsonNode preview = json(post("/api/imports/preview", pack, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean(), preview::toString);
        assertEquals(0, preview.get("totals").get("errors").asInt());
        // 모든 Concept 본문과 수정한 Question 2개가 갱신된다.
        assertEquals(packConcepts + 2, preview.get("totals").get("updated").asInt());
        assertEquals(200, post("/api/imports/apply", pack, preview.get("previewDigest").asText()).statusCode());
        assertEquals(concepts, jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id"));
        assertEquals(questions, jdbc.queryForList("select id, content_key, question_type, difficulty, status from question order by id"));
        assertEquals(links, jdbc.queryForList("select * from question_concept order by question_id, concept_id"));
        assertEquals(choices, jdbc.queryForList("select id, question_id, choice_key, display_order from question_choice order by id"));
        assertEquals(answers, jdbc.queryForList("select * from question_answer order by id"));
        assertEquals(history, personalHistorySnapshot());
        JsonNode repeated = json(post("/api/imports/preview", pack, null)).get("body");
        assertEquals(1 + packConcepts + packQuestions, repeated.get("totals").get("unchanged").asInt(), repeated::toString);
        for (String count : List.of("created", "updated", "errors")) assertEquals(0, repeated.get("totals").get(count).asInt());
        assertEquals(200, post("/api/imports/apply", pack, repeated.get("previewDigest").asText()).statusCode());
        assertEquals(history, personalHistorySnapshot());
    }

    @Test
    void javaTopicBatchPreviewApplyReimportPreservesCanonicalIdentitiesAndHistory() throws Exception {
        int expectedQuestions = 0;
        int expectedConcepts = 0;
        int expectedTopics = 0;
        for (var topicRow : objectMapper.readTree(Files.readString(Path.of("../content/java/topics.json")))) {
            String topic = topicRow.get("contentKey").asText().substring("java.core.".length());
            List<Part> pack = new ArrayList<>();
            pack.add(new Part("topic.json", "application/json", topicRow.toString()));
            try (var paths = Files.list(Path.of("../content/java/" + topic))) {
                for (Path path : paths.sorted().toList()) pack.add(new Part(path.getFileName().toString(), path.toString().endsWith(".md") ? "text/markdown" : "application/json", Files.readString(path)));
            }
            List<Part> older = new ArrayList<>();
            int topicQuestions = 0;
            for (Part part : pack) {
                if (part.type().equals("text/markdown")) {
                    older.add(new Part(part.name(), part.type(), part.content().split("\\r?\\n---\\r?\\n", 2)[0] + "\n---\n# 이전 본문\n"));
                } else if (part.name().equals("questions.json")) {
                    var rows = objectMapper.readTree(part.content());
                    topicQuestions = rows.size();
                    for (var row : rows) ((ObjectNode) row).put("explanationMarkdown", "이전 해설");
                    older.add(new Part(part.name(), part.type(), rows.toString()));
                } else older.add(part);
            }
            JsonNode initial = json(post("/api/imports/preview", older, null)).get("body");
            assertEquals(0, initial.get("totals").get("errors").asInt(), initial::toString);
            assertEquals(200, post("/api/imports/apply", older, initial.get("previewDigest").asText()).statusCode());
            expectedQuestions += topicQuestions;
            expectedTopics++;
            assertEquals(expectedQuestions, jdbc.queryForObject("select count(*) from question", Integer.class));
            var concepts = jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id");
            var questions = jdbc.queryForList("select id, content_key, question_type, difficulty, status from question order by id");
            var links = jdbc.queryForList("select * from question_concept order by question_id, concept_id");
            var choices = jdbc.queryForList("select id, question_id, choice_key, display_order from question_choice order by id");
            var answers = jdbc.queryForList("select * from question_answer order by id");
            var addedConcepts = jdbc.queryForList("select c.id from concept c join topic t on t.id = c.topic_id where t.content_key = ? order by c.id", "java.core." + topic);
            expectedConcepts += addedConcepts.size();
            for (var concept : addedConcepts) {
                long id = ((Number) concept.get("id")).longValue();
                long questionId = jdbc.queryForObject("select question_id from question_concept where concept_id = ? order by question_id limit 1", Long.class, id);
                jdbc.update("insert into concept_progress (concept_id, status, bookmarked) values (?, 'LEARNING', true)", id);
                jdbc.update("insert into personal_note (concept_id, content) values (?, '보존할 개인 노트')", id);
                jdbc.update("insert into concept_view_history (concept_id, viewed_at) values (?, current_timestamp)", id);
                long attemptId = insertAttempt(questionId);
                jdbc.update("update attempt set selected_choice_id = (select id from question_choice where question_id = ? order by display_order limit 1) where id = ?", questionId, attemptId);
                jdbc.update("insert into quiz_question (quiz_session_id, question_id, position) select quiz_session_id, question_id, 0 from attempt where id = ?", attemptId);
                jdbc.update("insert into wrong_note (question_id, status, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_id) values (?, 'ACTIVE', 1, current_timestamp, current_timestamp, ?)", questionId, attemptId);
                jdbc.update("insert into review_schedule (question_id, status, stage, due_at, last_processed_attempt_id) values (?, 'SCHEDULED', 1, current_timestamp + interval '1 day', ?)", questionId, attemptId);
                jdbc.update("insert into review_history (question_id, quiz_session_id, attempt_id, result, stage_before, stage_after, reviewed_at, next_due_at) select question_id, quiz_session_id, id, 'WRONG', 1, 1, current_timestamp, current_timestamp + interval '1 day' from attempt where id = ?", attemptId);
            }
            var history = personalHistorySnapshot();
            JsonNode preview = json(post("/api/imports/preview", pack, null)).get("body");
            assertTrue(preview.get("canApply").asBoolean(), preview::toString);
            assertEquals(0, preview.get("totals").get("errors").asInt());
            assertEquals(200, post("/api/imports/apply", pack, preview.get("previewDigest").asText()).statusCode());
            assertEquals(concepts, jdbc.queryForList("select id, content_key, topic_id, level, display_order from concept order by id"));
            assertEquals(questions, jdbc.queryForList("select id, content_key, question_type, difficulty, status from question order by id"));
            assertEquals(links, jdbc.queryForList("select * from question_concept order by question_id, concept_id"));
            assertEquals(choices, jdbc.queryForList("select id, question_id, choice_key, display_order from question_choice order by id"));
            assertEquals(answers, jdbc.queryForList("select * from question_answer order by id"));
            assertEquals(history, personalHistorySnapshot());
            JsonNode repeated = json(post("/api/imports/preview", pack, null)).get("body");
            assertEquals(1 + addedConcepts.size() + topicQuestions, repeated.get("totals").get("unchanged").asInt(), repeated::toString);
            for (String count : List.of("created", "updated", "errors")) assertEquals(0, repeated.get("totals").get(count).asInt());
            assertEquals(200, post("/api/imports/apply", pack, repeated.get("previewDigest").asText()).statusCode());
            assertEquals(history, personalHistorySnapshot());
        }
        assertEquals(expectedTopics, jdbc.queryForObject("select count(*) from topic", Integer.class));
        assertEquals(expectedConcepts, jdbc.queryForObject("select count(*) from concept", Integer.class));
        for (var history : personalHistorySnapshot().entrySet()) {
            assertEquals(expectedConcepts, history.getValue().size(), history.getKey());
        }
    }

    private Map<String, List<Map<String, Object>>> personalHistorySnapshot() {
        Map<String, List<Map<String, Object>>> result = new LinkedHashMap<>();
        for (String table : List.of("concept_progress", "personal_note", "concept_view_history", "quiz_session", "quiz_question", "attempt", "wrong_note", "review_schedule", "review_history")) {
            result.put(table, jdbc.queryForList("select * from " + table + " order by 1"));
        }
        return result;
    }

    @Test
    void conceptAndQuestionCanonicalUpdatesPreserveLearningAndHistory() throws Exception {
        List<Part> base = sampleParts();
        JsonNode initial = json(post("/api/imports/preview", base, null)).get("body");
        post("/api/imports/apply", base, initial.get("previewDigest").asText());
        long conceptId = jdbc.queryForObject("select id from concept where content_key = 'test.concept'", Long.class);
        jdbc.update("insert into concept_progress (concept_id, status, bookmarked) values (?, 'LEARNING', true)", conceptId);
        jdbc.update("insert into personal_note (concept_id, content) values (?, 'keep this note')", conceptId);
        long questionId = jdbc.queryForObject("select id from question where content_key = 'test.q1'", Long.class);
        long attemptId = insertAttempt(questionId);
        jdbc.update("insert into wrong_note (question_id, status, wrong_count, first_wrong_at, last_wrong_at, last_wrong_attempt_id) values (?, 'ACTIVE', 2, current_timestamp, current_timestamp, ?)", questionId, attemptId);
        jdbc.update("insert into review_schedule (question_id, status, stage, due_at, last_reviewed_at, last_processed_attempt_id) values (?, 'SCHEDULED', 1, current_timestamp + interval '1 day', current_timestamp, ?)", questionId, attemptId);
        jdbc.update("insert into review_history (question_id, quiz_session_id, attempt_id, result, stage_before, stage_after, reviewed_at, next_due_at) select question_id, quiz_session_id, id, 'WRONG', 1, 1, current_timestamp, current_timestamp + interval '1 day' from attempt where id = ?", attemptId);
        String changedConcept = "{\"kind\":\"concept\",\"contentKey\":\"test.concept\",\"topicContentKey\":\"test.topic\",\"slug\":\"test\",\"title\":\"Changed concept\",\"contentMarkdown\":\"# Changed\",\"level\":1,\"status\":\"PUBLISHED\"}";
        String changedQuestion = "{\"kind\":\"question\",\"contentKey\":\"test.q1\",\"promptMarkdown\":\"Changed prompt\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"MEDIUM\",\"status\":\"PUBLISHED\",\"conceptKeys\":[\"test.concept\"],\"choices\":[{\"key\":\"A\",\"content\":\"yes\",\"rationaleMarkdown\":\"Why yes\",\"displayOrder\":0},{\"key\":\"B\",\"content\":\"no\",\"rationaleMarkdown\":\"Why no\",\"displayOrder\":1}],\"correctChoiceKey\":\"A\"}";
        List<Part> changed = List.of(base.get(0), new Part("concept.json", "application/json", changedConcept), new Part("question.json", "application/json", changedQuestion));
        JsonNode preview = json(post("/api/imports/preview", changed, null)).get("body");

        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(200, post("/api/imports/apply", changed, preview.get("previewDigest").asText()).statusCode());
        assertEquals(1, jdbc.queryForObject("select count(*) from concept_progress where concept_id = ? and status = 'LEARNING' and bookmarked = true", Integer.class, conceptId));
        assertEquals("keep this note", jdbc.queryForObject("select content from personal_note where concept_id = ?", String.class, conceptId));
        assertEquals(1, jdbc.queryForObject("select count(*) from attempt where question_id = ?", Integer.class, questionId));
        assertEquals(1, jdbc.queryForObject("select count(*) from wrong_note where question_id = ?", Integer.class, questionId));
        assertEquals(1, jdbc.queryForObject("select count(*) from review_schedule where question_id = ?", Integer.class, questionId));
        assertEquals(1, jdbc.queryForObject("select count(*) from review_history where question_id = ?", Integer.class, questionId));
        assertEquals("Changed prompt", jdbc.queryForObject("select prompt_markdown from question where id = ?", String.class, questionId));
    }

    @Test
    void questionChoiceOrderSwapDoesNotViolateUniqueConstraint() throws Exception {
        List<Part> base = sampleParts();
        JsonNode initial = json(post("/api/imports/preview", base, null)).get("body");
        post("/api/imports/apply", base, initial.get("previewDigest").asText());
        String swappedQuestion = "{\"kind\":\"question\",\"contentKey\":\"test.q1\",\"promptMarkdown\":\"Choose\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\",\"status\":\"PUBLISHED\",\"conceptKeys\":[\"test.concept\"],\"choices\":[{\"key\":\"A\",\"content\":\"yes\",\"rationaleMarkdown\":\"Why yes\",\"displayOrder\":1},{\"key\":\"B\",\"content\":\"no\",\"rationaleMarkdown\":\"Why no\",\"displayOrder\":0}],\"correctChoiceKey\":\"A\"}";
        List<Part> swapped = List.of(base.get(0), base.get(1), new Part("question.json", "application/json", swappedQuestion));

        JsonNode preview = json(post("/api/imports/preview", swapped, null)).get("body");

        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(200, post("/api/imports/apply", swapped, preview.get("previewDigest").asText()).statusCode());
        long questionId = jdbc.queryForObject("select id from question where content_key = 'test.q1'", Long.class);
        assertEquals(1, jdbc.queryForObject("select display_order from question_choice where question_id = ? and choice_key = 'A'", Integer.class, questionId));
        assertEquals(0, jdbc.queryForObject("select display_order from question_choice where question_id = ? and choice_key = 'B'", Integer.class, questionId));
        JsonNode identicalPreview = json(post("/api/imports/preview", swapped, null)).get("body");
        assertEquals(0, identicalPreview.get("totals").get("created").asInt());
        assertEquals(0, identicalPreview.get("totals").get("updated").asInt());
        assertEquals(3, identicalPreview.get("totals").get("unchanged").asInt());
        assertTrue(identicalPreview.get("canApply").asBoolean());
    }

    @Test
    void existingUniqueSlugConflictIsPreviewError() throws Exception {
        jdbc.update("insert into topic (learning_area_id, content_key, slug, title, display_order, active) select id, 'existing.conflict', 'taken', 'Existing', 0, true from learning_area where slug = 'java'");
        List<Part> parts = List.of(new Part("conflict.json", "application/json", "{\"kind\":\"topic\",\"contentKey\":\"new.conflict\",\"areaSlug\":\"java\",\"slug\":\"taken\",\"title\":\"Conflict\"}"));

        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");

        assertFalse(preview.get("canApply").asBoolean());
        assertEquals("ERROR", preview.get("items").get(0).get("classification").asText());
        assertEquals(1, jdbc.queryForObject("select count(*) from topic", Integer.class));
    }

    @Test
    void topicSlugCreatedAfterPreviewMakesApplyStale() throws Exception {
        List<Part> parts = List.of(new Part("topic.json", "application/json", "{\"kind\":\"topic\",\"contentKey\":\"new.topic\",\"areaSlug\":\"java\",\"slug\":\"free\",\"title\":\"New\"}"));
        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");
        jdbc.update("insert into topic (learning_area_id, content_key, slug, title, display_order, active) select id, 'concurrent.topic', 'free', 'Concurrent', 0, true from learning_area where slug = 'java'");

        JsonNode response = json(post("/api/imports/apply", parts, preview.get("previewDigest").asText()));

        assertEquals(409, response.get("status").asInt());
        assertEquals("IMPORT_PREVIEW_STALE", response.get("body").get("code").asText());
        assertEquals(0, jdbc.queryForObject("select count(*) from topic where content_key = 'new.topic'", Integer.class));
    }

    @Test
    void conceptSlugCreatedAfterPreviewMakesApplyStale() throws Exception {
        jdbc.update("insert into topic (learning_area_id, content_key, slug, title, display_order, active) select id, 'test.topic', 'test', 'Test', 0, true from learning_area where slug = 'java'");
        List<Part> parts = List.of(new Part("concept.json", "application/json", "{\"kind\":\"concept\",\"contentKey\":\"new.concept\",\"topicContentKey\":\"test.topic\",\"slug\":\"free\",\"title\":\"New\",\"contentMarkdown\":\"Body\",\"level\":1,\"status\":\"DRAFT\"}"));
        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");
        long topicId = jdbc.queryForObject("select id from topic where content_key = 'test.topic'", Long.class);
        jdbc.update("insert into concept (topic_id, content_key, slug, title, content_markdown, level, status, display_order) values (?, 'concurrent.concept', 'free', 'Concurrent', 'Body', 1, 'DRAFT', 0)", topicId);

        JsonNode response = json(post("/api/imports/apply", parts, preview.get("previewDigest").asText()));

        assertEquals(409, response.get("status").asInt());
        assertEquals("IMPORT_PREVIEW_STALE", response.get("body").get("code").asText());
        assertEquals(0, jdbc.queryForObject("select count(*) from concept where content_key = 'new.concept'", Integer.class));
    }

    @Test
    void applyFailureRollsBackEarlierCanonicalMutations() throws Exception {
        long originalRevision = revision();
        jdbc.execute("create function test_import_failure() returns trigger language plpgsql as $$ begin if NEW.content_key = 'new.second' then raise exception 'forced apply failure'; end if; return NEW; end $$");
        jdbc.execute("create trigger test_import_failure_trigger before insert on topic for each row execute function test_import_failure()");
        List<Part> parts = List.of(new Part("topics.json", "application/json", "[{\"kind\":\"topic\",\"contentKey\":\"new.first\",\"areaSlug\":\"java\",\"slug\":\"fresh\",\"title\":\"Fresh\"},{\"kind\":\"topic\",\"contentKey\":\"new.second\",\"areaSlug\":\"java\",\"slug\":\"taken\",\"title\":\"Conflict\"}]"));
        JsonNode preview = json(post("/api/imports/preview", parts, null)).get("body");

        assertTrue(preview.get("canApply").asBoolean());
        assertNotEquals(200, post("/api/imports/apply", parts, preview.get("previewDigest").asText()).statusCode());
        assertEquals(0, jdbc.queryForObject("select count(*) from topic where content_key = 'new.first'", Integer.class));
        assertEquals(originalRevision, revision());
    }

    @Test
    void canonicalBootstrapMovesEmptyDatabaseToReadyAndIsIdempotent() throws Exception {
        long originalRevision = revision();
        JsonNode empty = json(get("/api/canonical-bootstrap/status")).get("body");
        assertEquals("EMPTY", empty.get("state").asText());
        assertEquals(0, empty.get("currentCounts").get("topics").asInt());

        JsonNode first = json(bootstrap()).get("body");
        assertTrue(first.get("success").asBoolean());
        long seededRevision = revision();
        assertTrue(seededRevision > originalRevision);
        assertEquals(CanonicalInventory.TOTAL_ITEMS, first.get("totals").get("created").asInt());
        assertEquals(15, jdbc.queryForObject("select count(*) from learning_area", Integer.class));
        assertEquals(CanonicalInventory.TOPICS, jdbc.queryForObject("select count(*) from topic", Integer.class));
        assertEquals(CanonicalInventory.CONCEPTS, jdbc.queryForObject("select count(*) from concept", Integer.class));
        assertEquals(CanonicalInventory.QUESTIONS, jdbc.queryForObject("select count(*) from question", Integer.class));

        JsonNode ready = json(get("/api/canonical-bootstrap/status")).get("body");
        assertEquals("READY", ready.get("state").asText());
        assertEquals(ready.get("totalBatches").asInt(), ready.get("readyBatches").asInt());
        assertEquals(CanonicalInventory.TOPICS, ready.get("currentCounts").get("topics").asInt());
        assertEquals(CanonicalInventory.CONCEPTS, ready.get("currentCounts").get("concepts").asInt());
        assertEquals(CanonicalInventory.QUESTIONS, ready.get("currentCounts").get("questions").asInt());

        JsonNode second = json(bootstrap()).get("body");
        assertTrue(second.get("success").asBoolean());
        assertEquals(CanonicalInventory.TOTAL_ITEMS, second.get("totals").get("unchanged").asInt());
        assertEquals(0, second.get("totals").get("created").asInt());
        assertEquals(0, second.get("totals").get("updated").asInt());
        assertEquals(seededRevision, revision());
    }

    @Test
    void canonicalBootstrapRecoversAfterACommittedPartialFailure() throws Exception {
        long originalRevision = revision();
        jdbc.execute("create function test_bootstrap_failure() returns trigger language plpgsql as $$ begin if NEW.content_key = 'java.core.api-design.builder-pattern-construction' then raise exception 'forced bootstrap failure'; end if; return NEW; end $$");
        jdbc.execute("create trigger test_bootstrap_failure_trigger before insert or update on concept for each row execute function test_bootstrap_failure()");

        JsonNode failed = json(bootstrap()).get("body");

        assertFalse(failed.get("success").asBoolean());
        assertEquals("PARTIAL", failed.get("state").asText());
        assertTrue(failed.get("completedBatches").asInt() > 0);
        assertTrue(jdbc.queryForObject("select count(*) from topic", Integer.class) > 0);
        assertTrue(jdbc.queryForObject("select count(*) from concept", Integer.class) > 0);
        assertTrue(jdbc.queryForObject("select count(*) from concept where content_key = 'java.core.api-design.builder-pattern-construction'", Integer.class) == 0);
        long partialRevision = revision();
        assertTrue(partialRevision > originalRevision);
        long committedRows = jdbc.queryForObject("""
                select (select count(*) from topic) + (select count(*) from concept)
                     + (select count(*) from reference) + (select count(*) from concept_reference)
                """, Long.class);
        assertEquals(committedRows, partialRevision - originalRevision);

        jdbc.execute("drop trigger test_bootstrap_failure_trigger on concept");
        jdbc.execute("drop function test_bootstrap_failure()");
        JsonNode recovered = json(bootstrap()).get("body");

        assertTrue(recovered.get("success").asBoolean());
        assertTrue(revision() > partialRevision);
        assertEquals("READY", recovered.get("state").asText());
        assertEquals(CanonicalInventory.TOPICS, jdbc.queryForObject("select count(*) from topic", Integer.class));
        assertEquals(CanonicalInventory.CONCEPTS, jdbc.queryForObject("select count(*) from concept", Integer.class));
        assertEquals(CanonicalInventory.QUESTIONS, jdbc.queryForObject("select count(*) from question", Integer.class));
    }

    @Test
    void previewApplyAndReimportDescriptiveRubricIdempotently() throws Exception {
        List<Part> base = sampleParts();
        String descriptiveQuestion = """
                {
                  "kind": "question",
                  "contentKey": "test.q-rubric",
                  "promptMarkdown": "Explain cgroup memory limit.",
                  "questionType": "DESCRIPTIVE",
                  "difficulty": "MEDIUM",
                  "status": "PUBLISHED",
                  "conceptKeys": ["test.concept"],
                  "modelAnswer": "Kernel reclaims memory first, then triggers OOM if limit cannot be met.",
                  "rubric": [
                    {"key": "reclaim", "point": "한도 도달 시 먼저 회수를 시도한다", "required": true},
                    {"key": "oom", "point": "회수 불가 시 OOM 처리된다", "required": true},
                    {"key": "cpu", "point": "CPU는 스로틀링된다", "required": false}
                  ]
                }
                """;
        List<Part> initial = List.of(base.get(0), base.get(1), new Part("question.json", "application/json", descriptiveQuestion));
        JsonNode preview = json(post("/api/imports/preview", initial, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean());
        assertEquals(3, preview.get("totals").get("created").asInt());

        JsonNode applied = json(post("/api/imports/apply", initial, preview.get("previewDigest").asText()));
        assertEquals(200, applied.get("status").asInt());
        assertEquals(3, jdbc.queryForObject("select count(*) from question_rubric_item", Integer.class));
        long reclaimId = jdbc.queryForObject("select id from question_rubric_item where item_key = 'reclaim'", Long.class);

        JsonNode reimportPreview = json(post("/api/imports/preview", initial, null)).get("body");
        assertEquals(3, reimportPreview.get("totals").get("unchanged").asInt());
        assertTrue(reimportPreview.get("canApply").asBoolean());

        String updatedQuestion = descriptiveQuestion.replace("한도 도달 시 먼저 회수를 시도한다", "메모리 한도 도달 시 커널이 먼저 회수를 시도한다");
        List<Part> updated = List.of(base.get(0), base.get(1), new Part("question.json", "application/json", updatedQuestion));
        JsonNode updatePreview = json(post("/api/imports/preview", updated, null)).get("body");
        assertEquals(1, updatePreview.get("totals").get("updated").asInt());
        assertTrue(updatePreview.get("canApply").asBoolean());
        assertEquals(200, post("/api/imports/apply", updated, updatePreview.get("previewDigest").asText()).statusCode());
        assertEquals(reclaimId, jdbc.queryForObject("select id from question_rubric_item where item_key = 'reclaim'", Long.class));
    }

    private static int conceptCount(List<Part> pack) {
        return (int) pack.stream().filter(part -> part.type().equals("text/markdown")).count();
    }

    private int questionCount(List<Part> pack) {
        return pack.stream().filter(part -> part.name().equals("questions.json"))
                .mapToInt(part -> objectMapper.readTree(part.content()).size())
                .sum();
    }

    private long insertAttempt(long questionId) {
        long sessionId = jdbc.queryForObject("insert into quiz_session (started_at, source) values (current_timestamp, 'STANDARD') returning id", Long.class);
        return jdbc.queryForObject("insert into attempt (quiz_session_id, question_id, grading_status, correct, answered_at, graded_at) values (?, ?, 'GRADED', false, current_timestamp, current_timestamp) returning id", Long.class, sessionId, questionId);
    }

    private JsonNode json(HttpResponse<String> response) throws Exception {
        return objectMapper.readTree("{\"status\":" + response.statusCode() + ",\"body\":" + response.body() + "}");
    }

    private HttpResponse<String> post(String path, List<Part> parts, String digest) throws Exception {
        String boundary = "----csforge-" + UUID.randomUUID();
        List<byte[]> chunks = new ArrayList<>();
        for (Part part : parts) chunks.add(part.file(boundary));
        if (digest != null) chunks.add(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"previewDigest\"\r\n\r\n" + digest + "\r\n").getBytes(StandardCharsets.UTF_8));
        chunks.add(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        int length = chunks.stream().mapToInt(bytes -> bytes.length).sum(); byte[] body = new byte[length]; int offset = 0;
        for (byte[] chunk : chunks) { System.arraycopy(chunk, 0, body, offset, chunk.length); offset += chunk.length; }
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).header("Content-Type", "multipart/form-data; boundary=" + boundary).POST(HttpRequest.BodyPublishers.ofByteArray(body)).build(), HttpResponse.BodyHandlers.ofString());
    }


    @Test
    void publicValidatorFollowsImportedRepresentationAndUnpublish() throws Exception {
        var fixture = sampleParts().subList(0, 2);
        Part topic = fixture.getFirst();
        Part original = fixture.getLast();
        Part concept = new Part(original.name(), original.type(), original.content()
                .replace("level: 1", "displayOrder: 10\nlevel: 1"));
        applyCacheFixture(List.of(topic, concept));
        long conceptId = json(get("/api/public/concepts?area=java")).get("body").get("items").get(0).get("id").asLong();
        String path = "/api/public/concepts/" + conceptId;
        var initial = get(path);
        String tag = initial.headers().firstValue("ETag").orElseThrow();
        assertTrue(tag.startsWith("W/\"public-concept-json-v1-" + conceptId + "-"));
        var notModified = get(path, "\"other\", " + tag.substring(2));
        assertEquals(304, notModified.statusCode());
        assertEquals("", notModified.body());
        assertEquals(tag, notModified.headers().firstValue("ETag").orElseThrow());
        assertTrue(notModified.headers().firstValue("Cache-Control").orElseThrow().contains("must-revalidate"));
        assertTrue(notModified.headers().allValues("Vary").contains("Accept"));
        assertEquals(304, get(path, "*").statusCode());
        var unacceptable = HTTP.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Accept", "text/plain").header("If-None-Match", tag).GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertEquals(406, unacceptable.statusCode());
        assertTrue(unacceptable.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
        assertTrue(get(path + "?preview=false", tag).headers().firstValue("ETag").isEmpty());

        String revised = concept.content().replace("# Test", "# Updated content");
        applyCacheFixture(List.of(topic, new Part(concept.name(), concept.type(), revised)));
        var afterBody = get(path, tag);
        assertEquals(200, afterBody.statusCode());
        assertTrue(afterBody.body().contains("Updated content"));
        var privateRead = get("/api/concepts/" + conceptId, tag);
        assertEquals(200, privateRead.statusCode());
        assertTrue(privateRead.body().contains("Updated content"));
        assertTrue(privateRead.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
        assertTrue(privateRead.headers().firstValue("ETag").isEmpty());
        String bodyTag = afterBody.headers().firstValue("ETag").orElseThrow();
        assertNotEquals(tag, bodyTag);

        Part renamedTopic = new Part(topic.name(), topic.type(), topic.content().replace("Test topic", "New topic metadata"));
        String withReference = revised.replace("\n---\n#", """

                references:
                  - url: https://example.org/reference
                    title: Public test reference
                    type: OFFICIAL
                ---
                #
                """.stripTrailing());
        applyCacheFixture(List.of(new Part(concept.name(), concept.type(), withReference)));
        var afterReference = get(path, bodyTag);
        assertEquals(200, afterReference.statusCode());
        assertTrue(afterReference.body().contains("Public test reference"));
        String referenceTag = afterReference.headers().firstValue("ETag").orElseThrow();

        applyCacheFixture(List.of(renamedTopic));
        var afterMetadata = get(path, referenceTag);
        assertEquals(200, afterMetadata.statusCode());
        assertTrue(afterMetadata.body().contains("New topic metadata"));
        assertTrue(afterMetadata.body().contains("Public test reference"));
        String metadataTag = afterMetadata.headers().firstValue("ETag").orElseThrow();

        Part neighbor = new Part("neighbor.md", concept.type(), revised
                .replace("contentKey: test.concept", "contentKey: test.neighbor")
                .replace("slug: test", "slug: neighbor")
                .replace("title: Test concept", "title: Neighbor concept")
                .replace("displayOrder: 10", "displayOrder: 20"));
        applyCacheFixture(List.of(neighbor));
        var afterNeighbor = get(path, metadataTag);
        assertEquals(200, afterNeighbor.statusCode());
        assertEquals("Neighbor concept", json(afterNeighbor).get("body").get("next").get("title").asText());
        assertEquals("Neighbor concept",
                json(afterNeighbor).get("body").get("relatedConcepts").get(0).get("title").asText());
        String neighborTag = afterNeighbor.headers().firstValue("ETag").orElseThrow();
        assertEquals(304, get(path, neighborTag).statusCode());

        Part predecessor = new Part("predecessor.md", concept.type(), neighbor.content()
                .replace("test.neighbor", "test.predecessor")
                .replace("slug: neighbor", "slug: predecessor")
                .replace("Neighbor concept", "Previous concept")
                .replace("displayOrder: 20", "displayOrder: 0"));
        applyCacheFixture(List.of(predecessor));
        var afterPredecessor = get(path, neighborTag);
        assertEquals(200, afterPredecessor.statusCode());
        assertEquals("Previous concept", json(afterPredecessor).get("body").get("previous").get("title").asText());
        String latestTag = afterPredecessor.headers().firstValue("ETag").orElseThrow();

        applyCacheFixture(List.of(new Part(concept.name(), concept.type(), withReference.replace("PUBLISHED", "DRAFT"))));
        var unpublished = get(path, latestTag);
        assertEquals(404, unpublished.statusCode());
        assertEquals(404, get(path, "*").statusCode());
        assertTrue(unpublished.headers().firstValue("Cache-Control").orElseThrow().contains("no-store"));
        assertTrue(unpublished.headers().firstValue("ETag").isEmpty());
    }

    @Test
    void revisionAndBodyShareAReadOnlySnapshotInsideAReadCommittedCaller() throws Exception {
        applyCacheFixture(sampleParts().subList(0, 2));
        long id = jdbc.queryForObject("select id from concept where content_key = 'test.concept'", Long.class);
        long originalRevision = revision();
        String originalTitle = jdbc.queryForObject("select title from concept where id = ?", String.class, id);
        try (var writer = Executors.newSingleThreadExecutor()) {
            new TransactionTemplate(transactions).executeWithoutResult(outer -> {
                assertEquals("read committed", jdbc.queryForObject("show transaction_isolation", String.class));
                var oldDetail = publicLearning.versionedConcept(id, version -> {
                    assertEquals(originalRevision, version.revision());
                    assertEquals("repeatable read", jdbc.queryForObject("show transaction_isolation", String.class));
                    assertEquals("on", jdbc.queryForObject("show transaction_read_only", String.class));
                    try {
                        assertEquals(1, writer.submit(() -> jdbc.update(
                                "update concept set title = 'Committed concurrently' where id = ?", id))
                                .get(10, TimeUnit.SECONDS));
                    } catch (Exception e) {
                        throw new AssertionError("Concurrent writer did not commit", e);
                    }
                    assertEquals(originalRevision, revision());
                    return false;
                }).orElseThrow();
                assertEquals(originalTitle, oldDetail.title());
                assertEquals("read committed", jdbc.queryForObject("show transaction_isolation", String.class));
                assertTrue(revision() > originalRevision);
            });
        }
        assertEquals("Committed concurrently", publicLearning.versionedConcept(id, version -> {
            assertTrue(version.revision() > originalRevision);
            return false;
        }).orElseThrow().title());
    }

    private long revision() {
        return jdbc.queryForObject("select revision from public_content_revision where id = 1", Long.class);
    }

    private void applyCacheFixture(List<Part> parts) throws Exception {
        var preview = json(post("/api/imports/preview", parts, null)).get("body");
        assertTrue(preview.get("canApply").asBoolean(), preview.toString());
        assertEquals(200, post("/api/imports/apply", parts, preview.get("previewDigest").asText()).statusCode());
    }

    private HttpResponse<String> get(String path, String etag) throws Exception {
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("If-None-Match", etag).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> get(String path) throws Exception {
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> bootstrap() throws Exception {
        return HTTP.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/canonical-bootstrap"))
                .header("Accept", "application/json").POST(HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.ofString());
    }

    private static List<Part> sampleParts() {
        return List.of(
                new Part("topic.json", "application/json", "{\"kind\":\"topic\",\"contentKey\":\"test.topic\",\"areaSlug\":\"java\",\"slug\":\"test\",\"title\":\"Test topic\"}"),
                new Part("concept.md", "text/markdown", "---\nkind: concept\ncontentKey: test.concept\ntopicContentKey: test.topic\nslug: test\ntitle: Test concept\nlevel: 1\nstatus: PUBLISHED\n---\n# Test\n"),
                new Part("question.json", "application/json", "{\"kind\":\"question\",\"contentKey\":\"test.q1\",\"promptMarkdown\":\"Choose\",\"questionType\":\"MULTIPLE_CHOICE\",\"difficulty\":\"EASY\",\"status\":\"PUBLISHED\",\"conceptKeys\":[\"test.concept\"],\"choices\":[{\"key\":\"A\",\"content\":\"yes\",\"rationaleMarkdown\":\"Why yes\",\"displayOrder\":0},{\"key\":\"B\",\"content\":\"no\",\"rationaleMarkdown\":\"Why no\",\"displayOrder\":1}],\"correctChoiceKey\":\"A\"}"));
    }

    private record Part(String name, String type, String content) {
        byte[] file(String boundary) { return ("--" + boundary + "\r\nContent-Disposition: form-data; name=\"files\"; filename=\"" + name + "\"\r\nContent-Type: " + type + "\r\n\r\n" + content + "\r\n").getBytes(StandardCharsets.UTF_8); }
    }
}
