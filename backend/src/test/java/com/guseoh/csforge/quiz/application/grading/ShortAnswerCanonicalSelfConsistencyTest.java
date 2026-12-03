package com.guseoh.csforge.quiz.application.grading;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.guseoh.csforge.importcontent.application.CanonicalContentFile;
import com.guseoh.csforge.importcontent.infrastructure.ClasspathCanonicalContentSource;
import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionDifficulty;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.quiz.domain.Attempt;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 정본 단답형 문항의 허용 답안이 실제 채점기에서 정답 처리되고, 부호를 뒤집은 값은 오답 처리되는지 검증한다. */
class ShortAnswerCanonicalSelfConsistencyTest {

    private static final Pattern SIGNED_NUMBER = Pattern.compile("(?<![\\p{L}\\p{N}])-(?=\\d)");

    private final ShortAnswerGradingStrategy gradingStrategy = new ShortAnswerGradingStrategy();

    @Test
    void everyAcceptedAnswerIsGradedCorrectAndAFlippedSignIsRejected() {
        List<String> failures = new ArrayList<>();
        int checked = 0;
        for (JsonNode node : canonicalShortAnswerQuestions()) {
            String key = node.path("contentKey").asString();
            Question question = Question.createDraft(key, "Prompt", QuestionType.SHORT_ANSWER,
                    QuestionDifficulty.LEVEL_2, "Explanation");
            List<String> accepted = new ArrayList<>();
            node.path("acceptedAnswers").forEach(answer -> accepted.add(answer.asString()));
            accepted.forEach(question::addAcceptedAnswer);

            for (String answer : accepted) {
                checked++;
                if (!grade(question, answer)) {
                    failures.add(key + " rejects its own accepted answer: " + answer);
                }
                if (SIGNED_NUMBER.matcher(answer).find()) {
                    String flipped = SIGNED_NUMBER.matcher(answer).replaceAll("");
                    if (accepted.stream().noneMatch(flipped::equals) && grade(question, flipped)) {
                        failures.add(key + " accepts the sign-flipped answer: " + flipped);
                    }
                }
            }
        }
        assertTrue(checked > 0, "No canonical short answers were loaded");
        assertFalse(!failures.isEmpty(), () -> String.join("\n", failures));
    }

    private boolean grade(Question question, String answer) {
        Attempt attempt = mock(Attempt.class);
        when(attempt.getAnswerText()).thenReturn(answer);
        return gradingStrategy.grade(question, attempt, List.copyOf(question.getAnswers())).correct();
    }

    private static List<JsonNode> canonicalShortAnswerQuestions() {
        ObjectMapper objectMapper = new ObjectMapper();
        List<JsonNode> questions = new ArrayList<>();
        for (CanonicalContentFile file : new ClasspathCanonicalContentSource().load()) {
            if (!file.path().endsWith("/questions.json")) {
                continue;
            }
            for (JsonNode question : objectMapper.readTree(file.content())) {
                if ("SHORT_ANSWER".equals(question.path("questionType").asString())) {
                    questions.add(question);
                }
            }
        }
        return questions;
    }
}
