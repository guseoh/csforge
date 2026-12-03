package com.guseoh.csforge.question.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.List;

import com.guseoh.csforge.importcontent.application.ContentImportValidator;
import com.guseoh.csforge.importcontent.application.ImportFilesCommand;
import com.guseoh.csforge.importcontent.application.ImportSourceFile;
import com.guseoh.csforge.importcontent.application.NormalizedImportItem;
import com.guseoh.csforge.importcontent.parser.ContentImportParser;
import com.guseoh.csforge.importcontent.validation.LearningVisualizationValidator;
import com.guseoh.csforge.importcontent.validation.VisualizationMarkdownValidator;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

/** 서술형·시나리오 rubric 도메인 규칙과 Import 검증 계약을 검증한다. */
class QuestionRubricTest {

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final ContentImportParser parser = new ContentImportParser(objectMapper);
    private final ContentImportValidator validator = new ContentImportValidator(
            new VisualizationMarkdownValidator(new LearningVisualizationValidator(objectMapper)));

    @Test
    void replaceRubricUpdatesExistingItemsByKeyAndPreservesOrder() {
        Question question = Question.createDraft(
                "os.cgroup.q3",
                "Explain cgroup memory limit.",
                QuestionType.SCENARIO,
                QuestionDifficulty.LEVEL_3,
                "Explanation");

        question.replaceRubric(List.of(
                new Question.RubricItemDraft("limit", "First point", true, 0),
                new Question.RubricItemDraft("oom", "Second point", true, 1)));
        QuestionRubricItem originalLimit = question.getRubricItems().get(0);

        question.replaceRubric(List.of(
                new Question.RubricItemDraft("limit", "Updated first point", false, 0),
                new Question.RubricItemDraft("cpu", "Third point", false, 1)));

        assertEquals(2, question.getRubricItems().size());
        assertTrue(question.getRubricItems().get(0) == originalLimit);
        assertEquals("Updated first point", question.getRubricItems().get(0).getPointMarkdown());
        assertFalse(question.getRubricItems().get(0).isRequired());
        assertEquals("cpu", question.getRubricItems().get(1).getItemKey());
    }

    @Test
    void replaceRubricRejectsNonDescriptiveQuestionTypes() {
        Question question = Question.createDraft(
                "os.cgroup.q1",
                "Choose one.",
                QuestionType.MULTIPLE_CHOICE,
                QuestionDifficulty.LEVEL_2,
                "Explanation");

        assertThrows(IllegalArgumentException.class, () -> question.replaceRubric(List.of(
                new Question.RubricItemDraft("limit", "Point", true, 0))));
    }

    @Test
    void validatorRejectsDuplicateKeysBlankPointAndMultipleChoiceRubric() {
        String duplicateKeyJson = """
                [{
                  "kind": "question",
                  "contentKey": "q.dup",
                  "promptMarkdown": "Prompt",
                  "questionType": "DESCRIPTIVE",
                  "difficulty": "MEDIUM",
                  "status": "PUBLISHED",
                  "conceptKeys": ["c.1"],
                  "modelAnswer": "Model",
                  "rubric": [
                    {"key": "k1", "point": "First", "required": true},
                    {"key": "k1", "point": "Second", "required": false}
                  ]
                }]
                """;
        NormalizedImportItem duplicateValidated = validate(duplicateKeyJson);
        assertTrue(duplicateValidated.errors().stream().anyMatch(e -> e.path().equals("rubric[1].key")));

        String blankPointJson = """
                [{
                  "kind": "question",
                  "contentKey": "q.blank",
                  "promptMarkdown": "Prompt",
                  "questionType": "DESCRIPTIVE",
                  "difficulty": "MEDIUM",
                  "status": "PUBLISHED",
                  "conceptKeys": ["c.1"],
                  "modelAnswer": "Model",
                  "rubric": [{"key": "k1", "point": "   "}]
                }]
                """;
        NormalizedImportItem blankValidated = validate(blankPointJson);
        assertTrue(blankValidated.errors().stream().anyMatch(e -> e.path().equals("rubric[0].point")));

        String mcRubricJson = """
                [{
                  "kind": "question",
                  "contentKey": "q.mc",
                  "promptMarkdown": "Prompt",
                  "questionType": "MULTIPLE_CHOICE",
                  "difficulty": "EASY",
                  "status": "PUBLISHED",
                  "conceptKeys": ["c.1"],
                  "choices": [
                    {"key": "A", "content": "One", "rationaleMarkdown": "Why A", "displayOrder": 0},
                    {"key": "B", "content": "Two", "rationaleMarkdown": "Why B", "displayOrder": 1}
                  ],
                  "correctChoiceKey": "A",
                  "rubric": [{"key": "k1", "point": "Not allowed"}]
                }]
                """;
        NormalizedImportItem mcValidated = validate(mcRubricJson);
        assertTrue(mcValidated.errors().stream().anyMatch(e -> e.path().equals("rubric")));
    }

    private NormalizedImportItem validate(String json) {
        List<NormalizedImportItem> parsed = parser.parse(new ImportFilesCommand(List.of(
                new ImportSourceFile("questions.json", json.getBytes(StandardCharsets.UTF_8)))));
        return validator.validate(parsed).get(0);
    }
}
