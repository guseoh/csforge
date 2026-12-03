package com.guseoh.csforge.importcontent.application;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import com.guseoh.csforge.learning.domain.ContentStatus;
import com.guseoh.csforge.learning.domain.ReferenceType;
import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionDifficulty;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.importcontent.validation.VisualizationMarkdownValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** 파싱된 item의 cross-file 참조와 domain 입력을 검증한다. */
@Component
@RequiredArgsConstructor
public class ContentImportValidator {
    private final VisualizationMarkdownValidator visualizationValidator;

    public List<NormalizedImportItem> validate(List<NormalizedImportItem> items) {
        Set<String> topics = new HashSet<>();
        Set<String> concepts = new HashSet<>();
        items.stream()
                .filter(item -> item.kind() == ImportItemKind.TOPIC && !item.isError())
                .map(NormalizedImportItem::contentKey)
                .forEach(topics::add);
        items.stream()
                .filter(item -> item.kind() == ImportItemKind.CONCEPT && !item.isError())
                .map(NormalizedImportItem::contentKey)
                .forEach(concepts::add);
        Map<String, NormalizedImportItem> definitions = new HashMap<>();
        Map<String, NormalizedImportItem> topicSlugs = new HashMap<>();
        Map<String, NormalizedImportItem> conceptSlugs = new HashMap<>();
        List<NormalizedImportItem> result = new ArrayList<>();
        for (NormalizedImportItem item : items) {
            List<ImportValidationError> errors = new ArrayList<>(item.errors());
            if (item.isSkipped()) {
                result.add(item);
                continue;
            }
            validateVisualizations(item, errors);
            if (item.contentKey() != null) {
                String identity = item.kind() + ":" + item.contentKey();
                NormalizedImportItem previous = definitions.putIfAbsent(identity, item);
                if (previous != null && !previous.sameCanonicalPayload(item)) {
                    errors.add(new ImportValidationError("contentKey", "충돌하는 contentKey가 같은 batch에 중복되었습니다"));
                }
            }
            if (item.kind() == ImportItemKind.TOPIC && item.areaSlug() != null && item.slug() != null) {
                NormalizedImportItem previousSlug = topicSlugs.putIfAbsent(item.areaSlug() + "\u0000" + item.slug(), item);
                if (previousSlug != null && !previousSlug.contentKey().equals(item.contentKey())) {
                    errors.add(new ImportValidationError("slug", "같은 LearningArea에 동일한 slug가 batch에 중복되었습니다"));
                }
            }
            if (item.kind() == ImportItemKind.CONCEPT && item.topicContentKey() != null && item.slug() != null) {
                NormalizedImportItem previousSlug = conceptSlugs.putIfAbsent(item.topicContentKey() + "\u0000" + item.slug(), item);
                if (previousSlug != null && !previousSlug.contentKey().equals(item.contentKey())) {
                    errors.add(new ImportValidationError("slug", "같은 Topic에 동일한 slug가 batch에 중복되었습니다"));
                }
            }
            if (item.kind() == ImportItemKind.TOPIC) {
                if (item.areaSlug() == null) errors.add(new ImportValidationError("areaSlug", "필수입니다"));
                if (item.title() == null) errors.add(new ImportValidationError("title", "필수입니다"));
            } else if (item.kind() == ImportItemKind.CONCEPT) {
                // Existing Topic existence is checked after the bounded DB preload.
                validateStatus(item.status(), errors);
                validateNonNegative(item.displayOrder(), "displayOrder", errors);
            } else if (item.kind() == ImportItemKind.QUESTION) {
                validateQuestion(item, concepts, errors);
            }
            if (item.kind() == ImportItemKind.TOPIC) {
                validateNonNegative(item.displayOrder(), "displayOrder", errors);
            }
            for (NormalizedReference ref : item.references()) {
                try {
                    ReferenceType.valueOf(ref.referenceType());
                } catch (Exception e) {
                    errors.add(new ImportValidationError("references.referenceType", "지원하지 않는 referenceType입니다"));
                }
                validateNonNegative(ref.displayOrder(), "references.displayOrder", errors);
            }
            result.add(copyWithErrors(item, errors));
        }
        return result;
    }

    private void validateVisualizations(NormalizedImportItem item, List<ImportValidationError> errors) {
        errors.addAll(visualizationValidator.validate(item.contentMarkdown(), "contentMarkdown"));
        errors.addAll(visualizationValidator.validate(item.promptMarkdown(), "promptMarkdown"));
        errors.addAll(visualizationValidator.validate(item.explanationMarkdown(), "explanationMarkdown"));
        errors.addAll(visualizationValidator.validate(item.modelAnswer(), "modelAnswer"));
        for (int index = 0; index < item.choices().size(); index++) {
            errors.addAll(visualizationValidator.validate(item.choices().get(index).content(), "choices[" + index + "].content"));
            errors.addAll(visualizationValidator.validate(item.choices().get(index).rationaleMarkdown(), "choices[" + index + "].rationaleMarkdown"));
        }
        for (int index = 0; index < item.rubric().size(); index++) {
            errors.addAll(visualizationValidator.validate(item.rubric().get(index).point(), "rubric[" + index + "].point"));
        }
    }

    private void validateQuestion(NormalizedImportItem item, Set<String> concepts, List<ImportValidationError> errors) {
        // Existing Concept existence is checked after the bounded DB preload.
        QuestionType type = null;
        try {
            type = QuestionType.valueOf(item.questionType());
        } catch (Exception e) {
            errors.add(new ImportValidationError("questionType", "지원하지 않는 questionType입니다"));
        }
        try {
            QuestionDifficulty.valueOf(item.difficulty());
        } catch (Exception e) {
            errors.add(new ImportValidationError("difficulty", "지원하지 않는 difficulty입니다"));
        }
        validateStatus(item.status(), errors);
        Set<String> choiceKeys = new HashSet<>();
        Set<Integer> orders = new HashSet<>();
        for (NormalizedChoice choice : item.choices()) {
            if (!choiceKeys.add(choice.key())) {
                errors.add(new ImportValidationError("choices.key", "choice key가 중복되었습니다"));
            }
            if (!orders.add(choice.displayOrder())) {
                errors.add(new ImportValidationError("choices.displayOrder", "choice displayOrder가 중복되었습니다"));
            }
        }
        Set<String> acceptedAnswers = new HashSet<>();
        for (String answer : item.acceptedAnswers()) {
            if (!acceptedAnswers.add(answer.toLowerCase(Locale.ROOT))) {
                errors.add(new ImportValidationError("acceptedAnswers", "accepted answer가 중복되었습니다"));
            }
        }
        try {
            Question.validateImportedStructure(type,
                    item.choices().stream().map(choice -> new Question.ChoiceDraft(
                            choice.key(), choice.content(), choice.rationaleMarkdown(), choice.displayOrder())).toList(),
                    item.correctChoiceKey(), item.acceptedAnswers(), item.modelAnswer());
        } catch (IllegalArgumentException exception) {
            errors.add(new ImportValidationError("questionStructure", exception.getMessage()));
        }
        validateRubric(item, type, errors);
        if ("PUBLISHED".equals(item.status()) && type != null) {
            switch (type) {
                case MULTIPLE_CHOICE -> validatePublishedMultipleChoice(item, choiceKeys, errors);
                case SHORT_ANSWER -> {
                    if (item.acceptedAnswers().isEmpty()) {
                        errors.add(new ImportValidationError("acceptedAnswers", "공개 단답형은 허용 답안이 필요합니다"));
                    }
                    if (item.explanationMarkdown() == null || item.explanationMarkdown().isBlank()) {
                        errors.add(new ImportValidationError("explanationMarkdown", "공개 단답형은 해설이 필요합니다"));
                    }
                }
                case DESCRIPTIVE, SCENARIO -> {
                    if (item.modelAnswer() == null) {
                        errors.add(new ImportValidationError("modelAnswer", "공개 서술형은 모범 답안이 필요합니다"));
                    }
                }
            }
        }
    }

    private static void validateRubric(
            NormalizedImportItem item,
            QuestionType type,
            List<ImportValidationError> errors) {
        if (item.rubric().isEmpty()) {
            return;
        }
        if (type != null && type != QuestionType.DESCRIPTIVE && type != QuestionType.SCENARIO) {
            errors.add(new ImportValidationError("rubric", "rubric은 서술형 또는 시나리오 문항에만 사용할 수 있습니다"));
            return;
        }
        Set<String> rubricKeys = new HashSet<>();
        for (int index = 0; index < item.rubric().size(); index++) {
            NormalizedRubricItem entry = item.rubric().get(index);
            if (entry.key() != null && !rubricKeys.add(entry.key())) {
                errors.add(new ImportValidationError("rubric[" + index + "].key", "rubric key가 중복되었습니다"));
            }
        }
        if (type != null && errors.stream().noneMatch(error -> error.path().startsWith("rubric"))) {
            try {
                Question.validateRubric(type, item.rubric().stream()
                        .map(entry -> new Question.RubricItemDraft(
                                entry.key(), entry.point(), entry.required(), entry.displayOrder()))
                        .toList());
            } catch (IllegalArgumentException exception) {
                errors.add(new ImportValidationError("rubric", exception.getMessage()));
            }
        }
    }

    private static void validatePublishedMultipleChoice(
            NormalizedImportItem item,
            Set<String> choiceKeys,
            List<ImportValidationError> errors) {
        if (item.choices().size() < 2) {
            errors.add(new ImportValidationError("choices", "공개 객관식은 선택지 2개 이상이 필요합니다"));
        }
        if (item.correctChoiceKey() == null || !choiceKeys.contains(item.correctChoiceKey())) {
            errors.add(new ImportValidationError("correctChoiceKey", "공개 객관식은 유효한 정답 선택지가 필요합니다"));
        }
        for (int index = 0; index < item.choices().size(); index++) {
            String rationale = item.choices().get(index).rationaleMarkdown();
            if (rationale == null || rationale.isBlank()) {
                errors.add(new ImportValidationError("choices[" + index + "].rationaleMarkdown",
                        "공개 객관식의 모든 선택지에는 해설이 필요합니다"));
            }
        }
    }

    private static void validateStatus(String status, List<ImportValidationError> errors) {
        try {
            ContentStatus.valueOf(status);
        } catch (Exception e) {
            errors.add(new ImportValidationError("status", "지원하지 않는 status입니다"));
        }
    }

    private static void validateNonNegative(int value, String path, List<ImportValidationError> errors) {
        if (value < 0) errors.add(new ImportValidationError(path, "0 이상이어야 합니다"));
    }

    private static NormalizedImportItem copyWithErrors(
            NormalizedImportItem item,
            List<ImportValidationError> errors) {
        return new NormalizedImportItem(
                item.fileName(),
                item.itemIndex(),
                item.kind(),
                item.contentKey(),
                item.areaSlug(),
                item.topicContentKey(),
                item.slug(),
                item.title(),
                item.description(),
                item.summary(),
                item.contentMarkdown(),
                item.level(),
                item.status(),
                item.displayOrder(),
                item.active(),
                item.references(),
                item.referencesDeclared(),
                item.promptMarkdown(),
                item.questionType(),
                item.difficulty(),
                item.explanationMarkdown(),
                item.conceptKeys(),
                item.choices(),
                item.correctChoiceKey(),
                item.acceptedAnswers(),
                item.modelAnswer(),
                item.rubric(),
                errors,
                item.skipReason());
    }
}
