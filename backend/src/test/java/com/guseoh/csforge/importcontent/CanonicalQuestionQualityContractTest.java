package com.guseoh.csforge.importcontent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.guseoh.csforge.importcontent.application.CanonicalContentFile;
import com.guseoh.csforge.importcontent.infrastructure.ClasspathCanonicalContentSource;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 모든 영역의 정본 문항에 공통으로 적용하는 출제 품질 차단 규칙을 검증한다. */
class CanonicalQuestionQualityContractTest {

    @Test
    void multipleChoiceOptionsDoNotUseStrongEmphasisThatCanRevealTheAnswer() {
        List<String> violations = new ArrayList<>();
        int checkedChoices = 0;
        for (JsonNode question : canonicalQuestions()) {
            for (JsonNode choice : question.path("choices")) {
                checkedChoices++;
                if (choice.path("content").asString().contains("**")) {
                    violations.add(question.path("contentKey").asString() + " choice " + choice.path("key").asString());
                }
            }
        }
        assertTrue(checkedChoices > 7000, "Canonical multiple-choice options were not loaded");
        assertEquals(List.of(), violations,
                "Put emphasis in rationaleMarkdown or the explanation; a bold option is a guessing cue");
    }

    private static List<JsonNode> canonicalQuestions() {
        ObjectMapper objectMapper = new ObjectMapper();
        List<JsonNode> questions = new ArrayList<>();
        for (CanonicalContentFile file : new ClasspathCanonicalContentSource().load()) {
            if (file.path().endsWith("/questions.json")) {
                objectMapper.readTree(file.content()).forEach(questions::add);
            }
        }
        return questions;
    }
}
