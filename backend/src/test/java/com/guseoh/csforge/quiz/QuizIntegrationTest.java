package com.guseoh.csforge.quiz;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.URI;
import java.sql.Connection;
import java.sql.Statement;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import com.guseoh.csforge.learning.domain.Concept;
import com.guseoh.csforge.learning.domain.ConceptRepository;
import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionDifficulty;
import com.guseoh.csforge.question.domain.QuestionRepository;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.test.PostgresIntegrationTestSupport;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(QuizIntegrationTest.FixedClockConfiguration.class)
class QuizIntegrationTest {

    private static final Instant BASE_TIME = Instant.parse("2026-08-30T00:00:00Z");
    private static final MutableClock TEST_CLOCK = new MutableClock(BASE_TIME);

    @Container
    static final PostgreSQLContainer<?> POSTGRES = PostgresIntegrationTestSupport.container("csforge_test");

    private static final HttpClient HTTP_CLIENT = HttpClient.newHttpClient();

    @DynamicPropertySource
    static void registerDatabaseProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.registerDataSourceProperties(registry, POSTGRES);
    }

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    DataSource dataSource;

    @Autowired
    ObjectMapper objectMapper;

    @Autowired
    ConceptRepository conceptRepository;

    @Autowired
    QuestionRepository questionRepository;

    @Value("${local.server.port}")
    int port;

    private long conceptId;
    private long multipleChoiceId;
    private long archivedQuestionId;
    private long draftQuestionId;
    private long shortAnswerId;
    private long descriptiveId;
    private long scenarioId;

    @BeforeEach
    void setUpFixture() {
        TEST_CLOCK.set(BASE_TIME);
        // Another test temporarily deactivates the Java area: restore fixture isolation.
        jdbc.update("UPDATE learning_area SET active = true WHERE slug = 'java'");
        jdbc.update("DELETE FROM attempt");
        jdbc.update("DELETE FROM quiz_question");
        jdbc.update("DELETE FROM quiz_session");
        jdbc.update("DELETE FROM question_concept");
        jdbc.update("DELETE FROM question_answer");
        jdbc.update("DELETE FROM question_choice");
        jdbc.update("DELETE FROM question");
        jdbc.update("DELETE FROM personal_note");
        jdbc.update("DELETE FROM concept_reference");
        jdbc.update("DELETE FROM concept_progress");
        jdbc.update("DELETE FROM concept");
        jdbc.update("DELETE FROM topic");

        long areaId = jdbc.queryForObject("SELECT id FROM learning_area WHERE slug = 'java'", Long.class);
        long topicId = jdbc.queryForObject(
                "INSERT INTO topic (learning_area_id, content_key, slug, title, display_order) VALUES (?, ?, ?, ?, ?) RETURNING id",
                Long.class,
                areaId,
                "quiz-topic",
                "quiz-topic",
                "Quiz topic",
                1);
        conceptId = insertConcept(topicId, "quiz-concept", "quiz-concept", "Quiz concept", 1);
        Concept concept = conceptRepository.getReferenceById(conceptId);
        multipleChoiceId = saveMultipleChoice(concept);
        shortAnswerId = saveShortAnswer(concept);
        descriptiveId = saveSelfCheckQuestion(
                concept,
                QuestionType.DESCRIPTIVE,
                "Describe transactions",
                "A transaction groups work atomically.");
        scenarioId = saveSelfCheckQuestion(
                concept,
                QuestionType.SCENARIO,
                "Design a retry",
                "Use bounded retries and idempotency.");
        jdbc.update(
                "INSERT INTO question (content_key, prompt_markdown, question_type, difficulty, status) VALUES (?, ?, ?, ?, ?)",
                "draft-question",
                "Draft",
                "SHORT_ANSWER",
                "LEVEL_2",
                "DRAFT");
        draftQuestionId = jdbc.queryForObject("SELECT id FROM question WHERE content_key = 'draft-question'", Long.class);
        archivedQuestionId = saveArchivedQuestion(concept);
    }

    @Test
    void refactorDailyLoopPreservesNoteBookmarkAttemptsAndReviewAcrossReadModels() throws Exception {
        // One connected transaction flow, using the app HTTP API and isolated PostgreSQL.
        assertEquals(200, request("POST", "/api/concepts/" + conceptId + "/view", null).statusCode());
        assertEquals(200, request("PUT", "/api/concepts/" + conceptId + "/note",
                "{\"content\":\"Original learner note\"}").statusCode());
        assertEquals(200, request("PATCH", "/api/concepts/" + conceptId + "/progress",
                "{\"status\":\"LEARNING\",\"bookmarked\":true}").statusCode());
        JsonNode categories = json(request("GET", "/api/bookmark-categories", null));
        long categoryId = categories.get(0).get("id").asLong();
        assertEquals(200, request("PUT", "/api/concepts/" + conceptId + "/bookmark-category",
                "{\"categoryId\":" + categoryId + "}").statusCode());
        int filteredBookmarkCount = json(request("GET",
                "/api/concepts?bookmarked=true&bookmarkCategoryId=" + categoryId, null))
                .get("page").get("totalElements").asInt();
        // Distinguish a broken fixture from a regression in the public search projection.
        assertTrue(jdbc.queryForObject(
                "select bookmarked from concept_progress where concept_id = ?",
                Boolean.class, conceptId));
        assertEquals(categoryId, jdbc.queryForObject(
                "select category_id from bookmark_category_concept where concept_id = ?",
                Long.class, conceptId));

        long quizId = createQuiz(1, null);
        assertEquals(200, request("PUT", "/api/quizzes/" + quizId + "/questions/"
                + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}").statusCode());
        assertEquals(200, request("POST", "/api/quizzes/" + quizId + "/submit", null).statusCode());
        JsonNode result = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertEquals(1, result.get("wrong").asInt());
        assertEquals("SCHEDULED", result.get("questions").get(0).get("reviewScheduleStatus").asText());
        assertEquals(200, request("GET", "/api/wrong-notes/" + multipleChoiceId, null).statusCode());
        JsonNode reviewRows = json(request("GET", "/api/reviews?size=20", null)).get("items");
        assertEquals(1, reviewRows.size());
        assertTrue(reviewRows.get(0).get("wrongNoteAvailable").asBoolean());
        assertTrue(json(request("GET", "/api/search?q=Quiz", null)).get("items").size() > 0);

        JsonNode understanding = json(request("GET",
                "/api/concepts/" + conceptId + "/understanding", null));
        assertEquals(1, understanding.get("evidence").get("finalizedAttempts").asInt());
        assertEquals(1, understanding.get("evidence").get("uniqueQuestions").asInt());
        assertEquals("NOT_ENOUGH_EVIDENCE", understanding.get("assessmentStatus").asText());
        JsonNode insights = json(request("GET", "/api/learning-insights?range=7d&area=java", null));
        assertEquals(1, insights.get("current").get("wrongAttempts").asInt());
        assertEquals(1, insights.get("current").get("viewedConcepts").asInt());

        JsonNode after = json(request("GET", "/api/concepts/" + conceptId, null));
        assertEquals("Original learner note", after.get("personalNote").get("content").asText());
        assertTrue(after.get("progress").get("bookmarked").asBoolean());
        assertEquals(categoryId, json(request("GET",
                "/api/concepts/" + conceptId + "/bookmark-category", null))
                .get("categoryId").asLong());
        assertEquals(1, jdbc.queryForObject("select count(*) from attempt where quiz_session_id = ?",
                Integer.class, quizId));
        assertEquals(1, jdbc.queryForObject("select count(*) from wrong_note where question_id = ?",
                Integer.class, multipleChoiceId));
        // Combined bookmark search must agree with the persisted classification across the full flow.
        assertEquals(1, filteredBookmarkCount,
                "Issue #268: bookmark classification exists in the DB, but the combined filter loses it");
    }

    @Test
    void availabilityFiltersPublishedLinkedQuestionsAndCreationUsesStableOrderWithoutLeakage() throws Exception {
        JsonNode availability = json(request(
                "GET",
                "/api/quizzes/availability?area=java&concept=" + conceptId + "&level=1&difficulty=EASY&state=ALL",
                null));
        assertEquals(1, availability.get("availableCount").asInt());

        HttpResponse<String> created = request("POST", "/api/quizzes", """
                {"areas":["java"],"concepts":[%d],"levels":[1],"difficulties":[],"questionTypes":[],"state":"ALL","count":4,"timeLimitSeconds":600}
                """.formatted(conceptId));
        assertEquals(201, created.statusCode());
        long quizId = json(created).get("quizId").asLong();

        HttpResponse<String> sessionResponse = request("GET", "/api/quizzes/" + quizId, null);
        assertEquals(200, sessionResponse.statusCode());
        JsonNode session = json(sessionResponse);
        assertEquals(4, session.get("questions").size());
        assertEquals(multipleChoiceId, session.get("questions").get(0).get("questionId").asLong());
        assertEquals(shortAnswerId, session.get("questions").get(1).get("questionId").asLong());
        assertTrue(session.get("questions").get(0).get("choices").size() >= 2);
        assertFalse(session.get("questions").get(0).get("choices").get(0).has("rationaleMarkdown"));
        assertFalse(session.toString().contains("rationaleMarkdown"));
        assertFalse(session.toString().contains("correctChoiceKey"));
        assertFalse(session.toString().contains("acceptedAnswers"));
        assertFalse(session.toString().contains("modelAnswer"));
        assertFalse(session.toString().contains("\"correct\""));

        assertEquals(0, json(request(
                "GET",
                "/api/quizzes/availability?area=java&concept=" + conceptId + "&state=UNSEEN",
                null)).get("availableCount").asInt());
        assertEquals(422, request("POST", "/api/quizzes", """
                {"areas":["java"],"concepts":[%d],"levels":[],"difficulties":[],"questionTypes":[],"state":"ALL","count":50,"timeLimitSeconds":null}
                """.formatted(conceptId)).statusCode());
    }

    @Test
    void repeatedQuizCreateWithOneKeyReturnsTheOriginalSessionDespiteAnotherActiveQuiz() throws Exception {
        long alreadyActiveQuizId = createQuiz(1, null);
        int sessionsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        String requestId = UUID.randomUUID().toString();
        String body = """
                {"areas":["java"],"concepts":[%d],"levels":[],"difficulties":[],"questionTypes":[],"state":"ALL","count":1,"timeLimitSeconds":null}
                """.formatted(conceptId);

        HttpResponse<String> firstResponse = request("POST", "/api/quizzes", body, requestId);
        assertEquals(201, firstResponse.statusCode(), firstResponse.body());
        JsonNode first = json(firstResponse);
        long createdQuizId = first.get("quizId").asLong();
        assertTrue(createdQuizId != alreadyActiveQuizId);
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));

        HttpResponse<String> retryResponse = request("POST", "/api/quizzes", body, requestId);
        assertEquals(201, retryResponse.statusCode(), retryResponse.body());
        JsonNode retry = json(retryResponse);
        assertEquals(createdQuizId, retry.get("quizId").asLong());
        assertEquals(first.get("startedAt").asText(), retry.get("startedAt").asText());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));

        String changedBody = body.replace("\"count\":1", "\"count\":2");
        HttpResponse<String> keyConflict = request("POST", "/api/quizzes", changedBody, requestId);
        assertEquals(409, keyConflict.statusCode());
        assertEquals("QUIZ_CREATION_KEY_CONFLICT", json(keyConflict).get("code").asText());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
    }

    @Test
    void concurrentQuizCreateWithSameKeyAndRequestReturnsOneSession() throws Exception {
        int sessionsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        String requestId = UUID.randomUUID().toString();
        String body = quizSetupBody(2);

        List<HttpResponse<String>> responses = concurrentQuizCreates(requestId, body, body);

        assertEquals(201, responses.get(0).statusCode(), responses.get(0).body());
        assertEquals(201, responses.get(1).statusCode(), responses.get(1).body());
        long quizId = json(responses.get(0)).get("quizId").asLong();
        assertEquals(quizId, json(responses.get(1)).get("quizId").asLong());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM quiz_session WHERE creation_request_id = ?::uuid",
                Integer.class,
                requestId));
        assertEquals(2, jdbc.queryForObject(
                "SELECT COUNT(*) FROM quiz_question WHERE quiz_session_id = ?",
                Integer.class,
                quizId));
        assertEquals(2, jdbc.queryForObject(
                "SELECT COUNT(*) FROM attempt WHERE quiz_session_id = ?",
                Integer.class,
                quizId));
    }

    @Test
    void concurrentQuizCreateWithSameKeyAndDifferentRequestReturnsConflictForLoser() throws Exception {
        int sessionsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        String requestId = UUID.randomUUID().toString();

        List<HttpResponse<String>> responses = concurrentQuizCreates(
                requestId,
                quizSetupBody(1),
                quizSetupBody(2));

        assertEquals(1, responses.stream().filter(response -> response.statusCode() == 201).count());
        assertEquals(1, responses.stream().filter(response -> response.statusCode() == 409).count());
        HttpResponse<String> created = responses.stream()
                .filter(response -> response.statusCode() == 201)
                .findFirst()
                .orElseThrow();
        HttpResponse<String> conflict = responses.stream()
                .filter(response -> response.statusCode() == 409)
                .findFirst()
                .orElseThrow();
        assertEquals("QUIZ_CREATION_KEY_CONFLICT", json(conflict).get("code").asText());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM quiz_session WHERE creation_request_id = ?::uuid",
                Integer.class,
                requestId));
        assertEquals(json(created).get("questionCount").asInt(), jdbc.queryForObject(
                "SELECT COUNT(*) FROM quiz_question WHERE quiz_session_id = ?",
                Integer.class,
                json(created).get("quizId").asLong()));
        assertEquals(json(created).get("questionCount").asInt(), jdbc.queryForObject(
                "SELECT COUNT(*) FROM attempt WHERE quiz_session_id = ?",
                Integer.class,
                json(created).get("quizId").asLong()));
    }

    private List<HttpResponse<String>> concurrentQuizCreates(String requestId, String firstBody, String secondBody)
            throws Exception {
        try (ExecutorService executor = Executors.newFixedThreadPool(2);
                Connection lockConnection = dataSource.getConnection()) {
            lockConnection.setAutoCommit(false);
            try (Statement statement = lockConnection.createStatement()) {
                statement.execute("SELECT id FROM content_import_lock WHERE id = 1 FOR UPDATE");
            }

            CountDownLatch ready = new CountDownLatch(2);
            CountDownLatch start = new CountDownLatch(1);
            Future<HttpResponse<String>> first = submitQuizCreate(executor, ready, start, requestId, firstBody);
            Future<HttpResponse<String>> second = submitQuizCreate(executor, ready, start, requestId, secondBody);
            assertTrue(ready.await(5, TimeUnit.SECONDS), "Both HTTP requests should be ready to start");
            start.countDown();
            assertTrue(awaitBlockedContentImportLocks(2), "Both requests should wait at the shared content/history guard");

            lockConnection.commit();
            return List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
        }
    }

    private Future<HttpResponse<String>> submitQuizCreate(
            ExecutorService executor,
            CountDownLatch ready,
            CountDownLatch start,
            String requestId,
            String body) {
        return executor.submit(() -> {
            ready.countDown();
            if (!start.await(5, TimeUnit.SECONDS)) {
                throw new IllegalStateException("Concurrent request start timed out");
            }
            return request("POST", "/api/quizzes", body, requestId);
        });
    }

    private boolean awaitBlockedContentImportLocks(int expectedCount) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (System.nanoTime() < deadline) {
            Integer blocked = jdbc.queryForObject("""
                    SELECT COUNT(*)
                    FROM pg_stat_activity
                    WHERE datname = current_database()
                      AND wait_event_type = 'Lock'
                      AND state = 'active'
                      AND query ILIKE '%content_import_lock%'
                    """, Integer.class);
            if (blocked != null && blocked == expectedCount) return true;
            Thread.sleep(10);
        }
        return false;
    }

    private String quizSetupBody(int count) {
        return """
                {"areas":["java"],"concepts":[%d],"levels":[],"difficulties":[],"questionTypes":[],"state":"ALL","count":%d,"timeLimitSeconds":null}
                """.formatted(conceptId, count);
    }

    @Test
    void repeatedReviewQuizCreateWithOneKeyReturnsTheSameReviewSession() throws Exception {
        jdbc.update(
                "INSERT INTO review_schedule (question_id, status, stage, due_at) VALUES (?, 'SCHEDULED', 1, ?)",
                multipleChoiceId,
                BASE_TIME.minusSeconds(1).atOffset(ZoneOffset.UTC));
        int sessionsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        String requestId = UUID.randomUUID().toString();

        HttpResponse<String> firstResponse = request("POST", "/api/reviews/quizzes", "{\"count\":1}", requestId);
        assertEquals(201, firstResponse.statusCode(), firstResponse.body());
        long createdQuizId = json(firstResponse).get("quizId").asLong();
        HttpResponse<String> retryResponse = request("POST", "/api/reviews/quizzes", "{\"count\":1}", requestId);
        assertEquals(201, retryResponse.statusCode(), retryResponse.body());
        assertEquals(createdQuizId, json(retryResponse).get("quizId").asLong());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
        assertEquals("REVIEW", json(request("GET", "/api/quizzes/" + createdQuizId, null)).get("source").asText());
    }

    @Test
    void directQuestionPracticeCreatesOneQuestionQuizOnlyForPublishedQuestions() throws Exception {
        int sessionsBefore = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);

        HttpResponse<String> created = request("POST", "/api/quizzes/questions/" + multipleChoiceId + "/practice", null);
        assertEquals(201, created.statusCode(), created.body());
        JsonNode quiz = json(created);
        assertEquals(1, quiz.get("questionCount").asInt());
        assertEquals("STANDARD", quiz.get("source").asText());
        assertEquals("IN_PROGRESS", quiz.get("status").asText());

        JsonNode session = json(request("GET", "/api/quizzes/" + quiz.get("quizId").asLong(), null));
        assertEquals(List.of(multipleChoiceId), questionIds(session));
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));

        HttpResponse<String> draft = request("POST", "/api/quizzes/questions/" + draftQuestionId + "/practice", null);
        assertEquals(404, draft.statusCode());
        assertEquals("QUIZ_QUESTION_NOT_FOUND", json(draft).get("code").asText());
        assertEquals(404, request("POST", "/api/quizzes/questions/" + archivedQuestionId + "/practice", null).statusCode());
        assertEquals(sessionsBefore + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
    }

    @Test
    void autosaveResumeRejectsIncompatibleAnswersAndBoundsPosition() throws Exception {
        long quizId = createQuiz(4, null);
        HttpResponse<String> savedChoice = request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":true}");
        assertEquals(200, savedChoice.statusCode());
        assertEquals("A", json(savedChoice).get("selectedChoiceKey").asText());

        JsonNode resumed = json(request("GET", "/api/quizzes/" + quizId, null));
        assertEquals("A", resumed.get("questions").get(0).get("answer").get("selectedChoiceKey").asText());
        assertTrue(resumed.get("questions").get(0).get("answer").get("reviewNeeded").asBoolean());
        assertFalse(resumed.toString().contains("correctChoiceKey"));
        assertFalse(resumed.toString().contains("rationaleMarkdown"));

        assertEquals(400, request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":null,\"answerText\":\"not compatible\",\"reviewNeeded\":false}").statusCode());
        assertEquals(200, request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + shortAnswerId + "/answer",
                "{\"selectedChoiceKey\":null,\"answerText\":\"Spring\",\"reviewNeeded\":false}").statusCode());
        assertEquals(204, request(
                "PATCH",
                "/api/quizzes/" + quizId + "/position",
                "{\"position\":2}").statusCode());
        assertEquals(400, request(
                "PATCH",
                "/api/quizzes/" + quizId + "/position",
                "{\"position\":99}").statusCode());
    }

    @Test
    void submitGradesAutomaticallyRequiresSelfCheckAndSupportsWrongRetry() throws Exception {
        long quizId = createQuiz(4, null);
        request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + shortAnswerId + "/answer",
                "{\"selectedChoiceKey\":null,\"answerText\":\"spring\",\"reviewNeeded\":false}");
        request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + descriptiveId + "/answer",
                "{\"selectedChoiceKey\":null,\"answerText\":\"transaction answer\",\"reviewNeeded\":false}");

        JsonNode submission = json(request("POST", "/api/quizzes/" + quizId + "/submit", null));
        assertEquals("SUBMITTED", submission.get("status").asText());
        assertEquals(1, submission.get("selfCheckPendingCount").asInt());
        JsonNode duplicate = json(request("POST", "/api/quizzes/" + quizId + "/submit", null));
        assertEquals(submission.get("submittedAt").asText(), duplicate.get("submittedAt").asText());

        JsonNode result = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertEquals(1, result.get("correct").asInt());
        assertEquals(1, result.get("wrong").asInt());
        assertEquals(1, result.get("unanswered").asInt());
        assertEquals(1, result.get("selfCheckPending").asInt());
        assertTrue(result.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertEquals("SCHEDULED", result.get("questions").get(0).get("reviewScheduleStatus").asText());
        assertFalse(result.get("questions").get(2).get("wrongNoteAvailable").asBoolean());
        assertTrue(result.get("questions").get(2).get("reviewScheduleStatus").isNull());
        assertFalse(result.get("questions").get(3).get("wrongNoteAvailable").asBoolean());
        assertTrue(result.get("questions").get(3).get("reviewScheduleStatus").isNull());
        assertEquals("A", result.get("questions").get(0).get("correctChoiceKey").asText());
        assertEquals("Correct because A is the invariant.",
                result.get("questions").get(0).get("choices").get(0).get("rationaleMarkdown").asText());
        assertEquals("Incorrect because B reverses the rule.",
                result.get("questions").get(0).get("choices").get(1).get("rationaleMarkdown").asText());
        assertFalse(result.get("questions").get(2).get("modelAnswer").isNull());
        assertEquals(409, request("POST", "/api/quizzes/" + quizId + "/retry-wrong", null).statusCode());
        assertEquals(409, request(
                "POST",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/retry",
                null).statusCode());

        JsonNode checked = json(request(
                "PATCH",
                "/api/quizzes/" + quizId + "/questions/" + descriptiveId + "/self-check",
                "{\"correct\":true}"));
        assertTrue(checked.get("correct").asBoolean());
        assertEquals("COMPLETED", checked.get("sessionStatus").asText());
        JsonNode retry = json(request("POST", "/api/quizzes/" + quizId + "/retry-wrong", null));
        assertNotNull(retry.get("quizId"));
        assertEquals(2, retry.get("questionCount").asInt());
        assertEquals("IN_PROGRESS", retry.get("status").asText());
    }

    @Test
    void injectedClockBlocksExpiredAutosaveButAllowsSubmission() throws Exception {
        long quizId = createQuiz(1, 60);
        TEST_CLOCK.set(BASE_TIME.plusSeconds(61));
        assertEquals(409, request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}").statusCode());
        JsonNode submission = json(request("POST", "/api/quizzes/" + quizId + "/submit", null));
        assertEquals("COMPLETED", submission.get("status").asText());
        JsonNode session = json(request("GET", "/api/quizzes/" + quizId, null));
        assertTrue(session.get("expired").asBoolean());
    }

    @Test
    void retryWithoutFinalizedWrongQuestionsReturnsARecoverableDomainError() throws Exception {
        long quizId = createQuiz(1, null);
        assertEquals(200, request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}").statusCode());
        JsonNode submission = json(request("POST", "/api/quizzes/" + quizId + "/submit", null));
        assertEquals("COMPLETED", submission.get("status").asText());
        assertEquals(422, request("POST", "/api/quizzes/" + quizId + "/retry-wrong", null).statusCode());
    }

    @Test
    void individualWrongRetryRequiresMembershipAndFinalWrongAttemptAndCreatesOneWrongRetryQuestion() throws Exception {
        long quizId = createQuizForQuestion(multipleChoiceId, "MULTIPLE_CHOICE");
        request("PUT", "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);

        String requestId = UUID.randomUUID().toString();
        int sessionsBeforeRetry = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        HttpResponse<String> retryResponse = request(
                "POST",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/retry",
                null,
                requestId);
        assertEquals(201, retryResponse.statusCode(), retryResponse.body());
        JsonNode retry = json(retryResponse);
        assertEquals(1, retry.get("questionCount").asInt());
        assertEquals("WRONG_RETRY", retry.get("source").asText());
        HttpResponse<String> repeatedRetry = request(
                "POST",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/retry",
                null,
                requestId);
        assertEquals(retry.get("quizId").asLong(), json(repeatedRetry).get("quizId").asLong());
        assertEquals(sessionsBeforeRetry + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
        JsonNode retrySession = json(request("GET", "/api/quizzes/" + retry.get("quizId").asLong(), null));
        assertEquals(1, retrySession.get("questions").size());
        assertEquals(multipleChoiceId, retrySession.get("questions").get(0).get("questionId").asLong());

        assertEquals(404, request(
                "POST",
                "/api/quizzes/" + quizId + "/questions/" + shortAnswerId + "/retry",
                null).statusCode());

        long correctQuizId = createQuizForQuestion(multipleChoiceId, "MULTIPLE_CHOICE");
        request("PUT", "/api/quizzes/" + correctQuizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + correctQuizId + "/submit", null);
        assertEquals(409, request(
                "POST",
                "/api/quizzes/" + correctQuizId + "/questions/" + multipleChoiceId + "/retry",
                null).statusCode());
    }

    @Test
    void repeatedWrongNoteRetryReturnsOneWrongRetrySession() throws Exception {
        long quizId = createQuizForQuestion(multipleChoiceId, "MULTIPLE_CHOICE");
        request("PUT", "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);
        String path = "/api/wrong-notes/" + multipleChoiceId + "/retry";
        String requestId = UUID.randomUUID().toString();
        int sessionsBeforeRetry = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);

        HttpResponse<String> firstResponse = request("POST", path, null, requestId);
        assertEquals(201, firstResponse.statusCode(), firstResponse.body());
        long createdQuizId = json(firstResponse).get("quizId").asLong();
        HttpResponse<String> retryResponse = request("POST", path, null, requestId);

        assertEquals(201, retryResponse.statusCode(), retryResponse.body());
        assertEquals(createdQuizId, json(retryResponse).get("quizId").asLong());
        assertEquals(sessionsBeforeRetry + 1, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));
        assertEquals("WRONG_RETRY", json(request("GET", "/api/quizzes/" + createdQuizId, null)).get("source").asText());
    }

    @Test
    void relatedConceptPracticeExcludesItsSourceCapsAtFiveAndUsesStableStandardSelection() throws Exception {
        Concept concept = conceptRepository.getReferenceById(conceptId);
        for (int index = 0; index < 4; index++) {
            saveRelatedPracticeQuestion(concept, "extra-" + index);
        }
        Question draft = Question.createDraft(
                "related-practice-draft",
                "Unpublished related question",
                QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2,
                "Draft explanation.");
        draft.addAcceptedAnswer("draft");
        draft.linkConcept(concept);
        questionRepository.saveAndFlush(draft);

        long sourceQuizId = createQuizForQuestion(multipleChoiceId, "MULTIPLE_CHOICE");
        request("PUT", "/api/quizzes/" + sourceQuizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + sourceQuizId + "/submit", null);

        String path = "/api/quizzes/questions/" + multipleChoiceId + "/concepts/" + conceptId + "/practice";
        String requestId = UUID.randomUUID().toString();
        HttpResponse<String> firstResponse = request("POST", path, null, requestId);
        assertEquals(201, firstResponse.statusCode(), firstResponse.body());
        JsonNode firstCreated = json(firstResponse);
        assertEquals(5, firstCreated.get("questionCount").asInt());
        assertEquals("STANDARD", firstCreated.get("source").asText());

        JsonNode firstSession = json(request("GET", "/api/quizzes/" + firstCreated.get("quizId").asLong(), null));
        List<Long> firstIds = questionIds(firstSession);
        List<Long> expectedIds = jdbc.queryForList(
                "SELECT q.id FROM question q JOIN question_concept qc ON qc.question_id = q.id "
                        + "WHERE qc.concept_id = ? AND q.id <> ? AND q.status = 'PUBLISHED' ORDER BY q.id LIMIT 5",
                Long.class,
                conceptId,
                multipleChoiceId);
        assertEquals(5, firstIds.size());
        assertFalse(firstIds.contains(multipleChoiceId));
        assertEquals(expectedIds, firstIds);

        JsonNode secondCreated = json(request("POST", path, null, requestId));
        assertEquals(firstCreated.get("quizId").asLong(), secondCreated.get("quizId").asLong());
        JsonNode secondSession = json(request("GET", "/api/quizzes/" + secondCreated.get("quizId").asLong(), null));
        assertEquals(firstIds, questionIds(secondSession));
    }

    @Test
    void relatedConceptPracticeAllowsSmallSetsAndRejectsInvalidOrEmptySelectionWithoutCreatingAQuiz() throws Exception {
        String path = "/api/quizzes/questions/" + multipleChoiceId + "/concepts/" + conceptId + "/practice";
        JsonNode smallSet = json(request("POST", path, null));
        assertEquals(3, smallSet.get("questionCount").asInt());
        assertEquals("STANDARD", smallSet.get("source").asText());

        long topicId = jdbc.queryForObject("SELECT id FROM topic WHERE slug = 'quiz-topic'", Long.class);
        long emptyConceptId = insertConcept(topicId, "only-source-concept", "only-source", "Only source", 1);
        jdbc.update(
                "INSERT INTO question_concept (question_id, concept_id) VALUES (?, ?)",
                multipleChoiceId,
                emptyConceptId);
        String emptyPath = "/api/quizzes/questions/" + multipleChoiceId + "/concepts/" + emptyConceptId + "/practice";
        int sessionsBeforeEmptySelection = jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class);
        HttpResponse<String> noOtherQuestions = request("POST", emptyPath, null);
        assertEquals(422, noOtherQuestions.statusCode());
        assertEquals("QUIZ_NO_RELATED_QUESTIONS", json(noOtherQuestions).get("code").asText());
        assertEquals(sessionsBeforeEmptySelection, jdbc.queryForObject("SELECT COUNT(*) FROM quiz_session", Integer.class));

        long unlinkedConceptId = insertConcept(topicId, "unlinked-concept", "unlinked", "Unlinked", 1);
        HttpResponse<String> unlinked = request(
                "POST",
                "/api/quizzes/questions/" + multipleChoiceId + "/concepts/" + unlinkedConceptId + "/practice",
                null);
        assertEquals(422, unlinked.statusCode());
        assertEquals("QUIZ_CONCEPT_NOT_RELATED", json(unlinked).get("code").asText());

        jdbc.update("UPDATE concept SET status = 'DRAFT' WHERE id = ?", conceptId);
        HttpResponse<String> unpublishedConcept = request("POST", path, null);
        assertEquals(422, unpublishedConcept.statusCode());
        assertEquals("QUIZ_CONCEPT_NOT_RELATED", json(unpublishedConcept).get("code").asText());

        jdbc.update("UPDATE concept SET status = 'PUBLISHED' WHERE id = ?", conceptId);
        jdbc.update("UPDATE topic SET active = false WHERE slug = 'quiz-topic'");
        HttpResponse<String> inactiveTopic = request("POST", path, null);
        assertEquals(422, inactiveTopic.statusCode());
        assertEquals("QUIZ_CONCEPT_NOT_RELATED", json(inactiveTopic).get("code").asText());

        jdbc.update("UPDATE topic SET active = true WHERE slug = 'quiz-topic'");
        jdbc.update("UPDATE learning_area SET active = false WHERE slug = 'java'");
        HttpResponse<String> inactiveArea = request("POST", path, null);
        assertEquals(422, inactiveArea.statusCode());
        assertEquals("QUIZ_CONCEPT_NOT_RELATED", json(inactiveArea).get("code").asText());
    }

    @Test
    void resultBreakdownCountsEveryDistinctRelatedTopic() throws Exception {
        long javaAreaId = jdbc.queryForObject("SELECT id FROM learning_area WHERE slug = 'java'", Long.class);
        long secondTopicId = jdbc.queryForObject(
                "INSERT INTO topic (learning_area_id, content_key, slug, title, display_order) VALUES (?, ?, ?, ?, ?) RETURNING id",
                Long.class,
                javaAreaId,
                "quiz-topic-two",
                "quiz-topic-two",
                "Quiz topic two",
                2);
        long secondConceptId = insertConcept(
                secondTopicId,
                "quiz-concept-two",
                "quiz-concept-two",
                "Quiz concept two",
                1);
        jdbc.update(
                "INSERT INTO question_concept (question_id, concept_id) VALUES (?, ?)",
                multipleChoiceId,
                secondConceptId);

        long quizId = createQuiz(1, null);
        request(
                "PUT",
                "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);

        JsonNode result = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertEquals(2, result.get("breakdown").size());
    }

    @Test
    void schemaConstraintsProtectQuizQuestionUniquenessAndNormalizedAcceptedAnswers() throws Exception {
        long quizId = createQuiz(1, null);
        assertTrue(jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'question_published_selection_idx'",
                Integer.class) > 0);
        assertTrue(jdbc.queryForObject(
                "SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'attempt_question_answered_idx'",
                Integer.class) > 0);
        assertEquals(1, jdbc.queryForObject(
                "SELECT COUNT(*) FROM quiz_question WHERE quiz_session_id = ?",
                Integer.class,
                quizId));
        assertThrowsIntegrity(() -> jdbc.update(
                "INSERT INTO quiz_question (quiz_session_id, question_id, position) VALUES (?, ?, ?)",
                quizId,
                multipleChoiceId,
                0));
        assertThrowsIntegrity(() -> jdbc.update(
                "INSERT INTO question_answer (question_id, answer_kind, answer_text, display_order) VALUES (?, 'ACCEPTED_TEXT', ?, ?)",
                shortAnswerId,
                " Spring ",
                99));
    }

    @Test
    void finalizedOutcomesCreateWrongNotesAndProgressReviewUntilMastered() throws Exception {
        long quizId = createQuiz(1, null);
        request("PUT", "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);
        request("POST", "/api/quizzes/" + quizId + "/submit", null);

        JsonNode wrongList = json(request("GET", "/api/wrong-notes?size=20", null));
        assertEquals(1, wrongList.get("items").size());
        assertEquals(1, wrongList.get("items").get(0).get("wrongCount").asInt());
        JsonNode initialResult = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertTrue(initialResult.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertEquals("SCHEDULED", initialResult.get("questions").get(0).get("reviewScheduleStatus").asText());
        JsonNode detail = json(request("GET", "/api/wrong-notes/" + multipleChoiceId, null));
        assertEquals("B", detail.get("latestWrongAttempt").get("selectedChoiceKey").asText());
        assertEquals("B", detail.get("latestWrongAttempt").get("selectedChoiceContentMarkdown").asText());
        assertEquals("A", detail.get("answer").get("correctChoiceKey").asText());
        assertEquals("A", detail.get("answer").get("correctChoiceContentMarkdown").asText());
        assertEquals("Incorrect because B reverses the rule.",
                detail.get("question").get("choices").get(1).get("rationaleMarkdown").asText());
        assertEquals("Correct because A is the invariant.",
                detail.get("question").get("choices").get(0).get("rationaleMarkdown").asText());
        assertEquals(1, json(request("GET", "/api/wrong-notes/" + multipleChoiceId + "/attempts", null)).get("items").size());

        JsonNode retryCreated = json(request(
                "POST", "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/retry", null));
        long wrongRetryQuizId = retryCreated.get("quizId").asLong();
        request("PUT", "/api/quizzes/" + wrongRetryQuizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + wrongRetryQuizId + "/submit", null);
        JsonNode retryResult = json(request("GET", "/api/quizzes/" + wrongRetryQuizId + "/result", null));
        assertTrue(retryResult.get("questions").get(0).get("correct").asBoolean());
        assertTrue(retryResult.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertEquals("SCHEDULED", retryResult.get("questions").get(0).get("reviewScheduleStatus").asText());

        completeReviewCorrectly(1);
        assertEquals(2, reviewStage());
        completeReviewCorrectly(3);
        assertEquals(3, reviewStage());
        completeReviewCorrectly(7);
        assertEquals(4, reviewStage());
        completeReviewCorrectly(14);
        JsonNode mastered = json(request("GET", "/api/reviews?status=MASTERED&size=20", null));
        assertEquals(1, mastered.get("items").size());
        assertTrue(mastered.get("items").get(0).get("dueAt").isNull());

        HttpResponse<String> scheduledResponse = request("POST", "/api/reviews/questions/" + multipleChoiceId + "/schedule", null);
        assertEquals(200, scheduledResponse.statusCode(), scheduledResponse.body());
        assertFalse(json(scheduledResponse).get("dueAt").isNull());
        TEST_CLOCK.set(TEST_CLOCK.instant().plusSeconds(86_401));
        HttpResponse<String> reactivatedResponse = request("POST", "/api/reviews/quizzes", "{\"count\":1,\"mode\":\"DUE\"}");
        assertEquals(201, reactivatedResponse.statusCode(), reactivatedResponse.body());
        JsonNode reactivated = json(reactivatedResponse);
        long retryQuizId = reactivated.get("quizId").asLong();
        assertEquals("REVIEW", json(request("GET", "/api/quizzes/" + retryQuizId, null)).get("source").asText());
        request("PUT", "/api/quizzes/" + retryQuizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"B\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + retryQuizId + "/submit", null);
        JsonNode reactivatedList = json(request("GET", "/api/wrong-notes?size=20", null));
        assertEquals(2, reactivatedList.get("items").get(0).get("wrongCount").asInt());
        assertEquals("SCHEDULED", json(request("GET", "/api/reviews?size=20", null)).get("items").get(0).get("status").asText());
    }

    @Test
    void selfCheckIsNotProcessedUntilFinalizedAndDuplicateCheckIsIdempotent() throws Exception {
        long quizId = createQuizForQuestion(descriptiveId, "DESCRIPTIVE");
        request("PUT", "/api/quizzes/" + quizId + "/questions/" + descriptiveId + "/answer",
                "{\"selectedChoiceKey\":null,\"answerText\":\"my explanation\",\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);
        assertEquals(0, json(request("GET", "/api/wrong-notes?size=20", null)).get("items").size());

        JsonNode pendingResult = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertFalse(pendingResult.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertTrue(pendingResult.get("questions").get(0).get("reviewScheduleStatus").isNull());

        request("PATCH", "/api/quizzes/" + quizId + "/questions/" + descriptiveId + "/self-check", "{\"correct\":false}");
        request("PATCH", "/api/quizzes/" + quizId + "/questions/" + descriptiveId + "/self-check", "{\"correct\":false}");
        JsonNode finalizedResult = json(request("GET", "/api/quizzes/" + quizId + "/result", null));
        assertTrue(finalizedResult.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertEquals("SCHEDULED", finalizedResult.get("questions").get(0).get("reviewScheduleStatus").asText());
        JsonNode wrong = json(request("GET", "/api/wrong-notes?size=20", null));
        assertEquals(1, wrong.get("items").size());
        assertEquals(1, wrong.get("items").get(0).get("wrongCount").asInt());
    }

    @Test
    void standardCorrectOnlySchedulesWhenReviewNeededIsExplicit() throws Exception {
        long firstQuiz = createQuiz(1, null);
        request("PUT", "/api/quizzes/" + firstQuiz + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + firstQuiz + "/submit", null);
        assertEquals(0, json(request("GET", "/api/reviews?size=20", null)).get("items").size());

        long secondQuiz = createQuiz(1, null);
        request("PUT", "/api/quizzes/" + secondQuiz + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":true}");
        request("POST", "/api/quizzes/" + secondQuiz + "/submit", null);
        JsonNode result = json(request("GET", "/api/quizzes/" + secondQuiz + "/result", null));
        assertFalse(result.get("questions").get(0).get("wrongNoteAvailable").asBoolean());
        assertEquals("SCHEDULED", result.get("questions").get(0).get("reviewScheduleStatus").asText());
        JsonNode scheduled = json(request("GET", "/api/reviews?size=20", null));
        assertEquals(1, scheduled.get("items").size());
        assertEquals(1, scheduled.get("items").get(0).get("stage").asInt());
        assertFalse(scheduled.get("items").get(0).get("wrongNoteAvailable").asBoolean(),
                "Correct answers explicitly scheduled for review must not link to a missing Wrong Note");
    }

    private void completeReviewCorrectly(int days) throws Exception {
        TEST_CLOCK.set(TEST_CLOCK.instant().plusSeconds(days * 86_400L + 1));
        JsonNode created = json(request("POST", "/api/reviews/quizzes", "{\"count\":1,\"mode\":\"OVERDUE_FIRST\"}"));
        long quizId = created.get("quizId").asLong();
        assertEquals("REVIEW", json(request("GET", "/api/quizzes/" + quizId, null)).get("source").asText());
        request("PUT", "/api/quizzes/" + quizId + "/questions/" + multipleChoiceId + "/answer",
                "{\"selectedChoiceKey\":\"A\",\"answerText\":null,\"reviewNeeded\":false}");
        request("POST", "/api/quizzes/" + quizId + "/submit", null);
    }

    private int reviewStage() throws Exception {
        return json(request("GET", "/api/reviews?size=20", null)).get("items").get(0).get("stage").asInt();
    }

    private long createQuiz(int count, Integer timeLimitSeconds) throws Exception {
        String time = timeLimitSeconds == null ? "null" : timeLimitSeconds.toString();
        HttpResponse<String> response = request("POST", "/api/quizzes", """
                {"areas":["java"],"concepts":[%d],"levels":[],"difficulties":[],"questionTypes":[],"state":"ALL","count":%d,"timeLimitSeconds":%s}
                """.formatted(conceptId, count, time));
        assertEquals(201, response.statusCode(), response.body());
        return json(response).get("quizId").asLong();
    }

    private long createQuizForQuestion(long questionId, String questionType) throws Exception {
        HttpResponse<String> response = request("POST", "/api/quizzes", """
                {"areas":["java"],"concepts":[%d],"levels":[],"difficulties":[],"questionTypes":["%s"],"state":"ALL","count":1,"timeLimitSeconds":null}
                """.formatted(conceptId, questionType));
        assertEquals(201, response.statusCode(), response.body());
        return json(response).get("quizId").asLong();
    }

    private long saveMultipleChoice(Concept concept) {
        Question question = Question.createDraft(
                "mcq-question",
                "Which answer is correct?",
                QuestionType.MULTIPLE_CHOICE,
                QuestionDifficulty.LEVEL_2,
                "Choose A.");
        var first = question.addChoice("A", "A", "Correct because A is the invariant.", 0);
        question.addChoice("B", "B", "Incorrect because B reverses the rule.", 1);
        question.defineCorrectChoice(first);
        question.linkConcept(concept);
        question.publish();
        return questionRepository.saveAndFlush(question).getId();
    }

    private long saveRelatedPracticeQuestion(Concept concept, String contentKeySuffix) {
        Question question = Question.createDraft(
                "related-practice-" + contentKeySuffix,
                "Practice question " + contentKeySuffix,
                QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2,
                "A related practice question.");
        question.addAcceptedAnswer("answer-" + contentKeySuffix);
        question.linkConcept(concept);
        question.publish();
        return questionRepository.saveAndFlush(question).getId();
    }

    private long saveArchivedQuestion(Concept concept) {
        Question question = Question.createDraft(
                "archived-question",
                "Archived practice question",
                QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2,
                "An answer.");
        question.addAcceptedAnswer("answer");
        question.linkConcept(concept);
        question.publish();
        question.archive();
        return questionRepository.saveAndFlush(question).getId();
    }

    private long saveShortAnswer(Concept concept) {
        Question question = Question.createDraft(
                "short-question",
                "Name the framework.",
                QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_3,
                "Spring is accepted.");
        question.addAcceptedAnswer("spring");
        question.addAcceptedAnswer("Spring Boot");
        question.linkConcept(concept);
        question.publish();
        return questionRepository.saveAndFlush(question).getId();
    }

    private long saveSelfCheckQuestion(Concept concept, QuestionType type, String prompt, String modelAnswer) {
        Question question = Question.createDraft(
                type == QuestionType.DESCRIPTIVE ? "descriptive-question" : "scenario-question",
                prompt,
                type,
                QuestionDifficulty.LEVEL_5,
                "Compare with the model.");
        question.defineModelAnswer(modelAnswer);
        question.linkConcept(concept);
        question.publish();
        return questionRepository.saveAndFlush(question).getId();
    }

    private long insertConcept(long topicId, String contentKey, String slug, String title, int level) {
        return jdbc.queryForObject(
                "INSERT INTO concept (topic_id, content_key, slug, title, content_markdown, level, status, display_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
                Long.class,
                topicId,
                contentKey,
                slug,
                title,
                "# Quiz concept",
                level,
                "PUBLISHED",
                1);
    }

    private HttpResponse<String> request(String method, String path, String body)
            throws IOException, InterruptedException {
        return request(method, path, body, null);
    }

    private HttpResponse<String> request(String method, String path, String body, String requestId)
            throws IOException, InterruptedException {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Accept", "application/json");
        if (requestId != null) {
            builder.header("Idempotency-Key", requestId);
        }
        if (body == null) {
            builder.method(method, HttpRequest.BodyPublishers.noBody());
        } else {
            builder.header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(body));
        }
        return HTTP_CLIENT.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode json(HttpResponse<String> response) throws IOException {
        return objectMapper.readTree(response.body());
    }

    private List<Long> questionIds(JsonNode quizSession) {
        List<Long> questionIds = new ArrayList<>();
        quizSession.get("questions").forEach(question -> questionIds.add(question.get("questionId").asLong()));
        return List.copyOf(questionIds);
    }

    private void assertThrowsIntegrity(ThrowingRunnable action) {
        try {
            action.run();
        } catch (DataIntegrityViolationException expected) {
            return;
        } catch (Exception exception) {
            throw new AssertionError(exception);
        }
        throw new AssertionError("Expected a database integrity violation");
    }

    @FunctionalInterface
    private interface ThrowingRunnable {
        void run() throws Exception;
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfiguration {
        @Bean
        @Primary
        Clock testClock() {
            return TEST_CLOCK;
        }
    }

    static final class MutableClock extends Clock {
        private Instant instant;

        MutableClock(Instant instant) {
            this.instant = instant;
        }

        void set(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneOffset getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
