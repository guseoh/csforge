package com.guseoh.csforge.wrongnote.application;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guseoh.csforge.question.domain.QuestionAnswer;
import com.guseoh.csforge.question.domain.QuestionAnswerKind;
import com.guseoh.csforge.question.domain.QuestionAnswerRepository;
import com.guseoh.csforge.question.domain.QuestionChoice;
import com.guseoh.csforge.question.domain.QuestionChoiceRepository;
import com.guseoh.csforge.question.domain.QuestionConceptSummary;
import com.guseoh.csforge.question.domain.QuestionConceptRepository;
import com.guseoh.csforge.question.domain.QuestionRubricItem;
import com.guseoh.csforge.question.domain.QuestionRubricItemRepository;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.ai.domain.WrongAnswerAnalysisRepository;
import com.guseoh.csforge.ai.domain.WrongAnswerAnalysisStatus;
import com.guseoh.csforge.ai.domain.WrongAnswerAnalysisStatusProjection;
import com.guseoh.csforge.quiz.domain.Attempt;
import com.guseoh.csforge.quiz.domain.AttemptRepository;
import com.guseoh.csforge.review.domain.ReviewSchedule;
import com.guseoh.csforge.review.domain.ReviewScheduleRepository;
import com.guseoh.csforge.wrongnote.domain.WrongNote;
import com.guseoh.csforge.wrongnote.domain.WrongNoteRepository;
import com.guseoh.csforge.wrongnote.infrastructure.WrongNoteSearchRepository;

/**
 * 오답 노트 목록·상세·bounded history 조회를 처리한다.
 */
@Service
@RequiredArgsConstructor
public class WrongNoteQueryService {

    private final WrongNoteSearchRepository searchRepository;
    private final WrongNoteRepository wrongNoteRepository;
    private final ReviewScheduleRepository scheduleRepository;
    private final QuestionConceptRepository conceptRepository;
    private final QuestionAnswerRepository answerRepository;
    private final QuestionChoiceRepository choiceRepository;
    private final QuestionRubricItemRepository rubricRepository;
    private final AttemptRepository attemptRepository;
    private final WrongAnswerAnalysisRepository analysisRepository;
    private final Clock clock;

    @Transactional(readOnly = true)
    public WrongNotePageView list(WrongNoteListCriteria criteria, int page, int size) {
        WrongNoteListCriteria timedCriteria = criteria.at(Instant.now(clock));
        Page<WrongNote> result = searchRepository.search(timedCriteria, PageRequest.of(page, size));
        List<Long> questionIds = result.getContent().stream().map(note -> note.getQuestion().getId()).toList();
        Map<Long, List<QuestionConceptSummary>> concepts = groupedConcepts(questionIds);
        Map<Long, ReviewSchedule> schedules = scheduleRepository.findByQuestionIdIn(questionIds).stream()
                .collect(Collectors.toMap(ReviewSchedule::getQuestionId, item -> item));
        List<Long> attemptIds = result.getContent().stream()
                .map(WrongNote::getLastWrongAttempt)
                .filter(java.util.Objects::nonNull)
                .map(Attempt::getId)
                .toList();
        Map<Long, WrongAnswerAnalysisStatus> analysisStatuses = attemptIds.isEmpty() ? Map.of() : analysisRepository.findStatusesByAttemptIdIn(attemptIds).stream()
                .collect(Collectors.toMap(WrongAnswerAnalysisStatusProjection::getAttemptId, WrongAnswerAnalysisStatusProjection::getStatus));
        List<WrongNoteListItemView> items = result.getContent().stream()
                .map(note -> toListItem(note, concepts.getOrDefault(note.getQuestion().getId(), List.of()), schedules.get(note.getQuestion().getId()), analysisStatuses))
                .toList();
        return new WrongNotePageView(items, result.getTotalElements(), page, size);
    }

    @Transactional(readOnly = true)
    public WrongNoteDetailView detail(long questionId) {
        WrongNote note = wrongNoteRepository.findByQuestionId(questionId)
                .orElseThrow(WrongNoteNotFoundException::new);
        List<QuestionConceptSummary> concepts = conceptRepository.findSummariesForQuestionIds(List.of(questionId));
        List<QuestionAnswer> answers = answerRepository.findForQuestionIds(List.of(questionId));
        List<WrongNoteChoiceView> choices = note.getQuestion().getQuestionType() == QuestionType.MULTIPLE_CHOICE
                ? choiceRepository.findForQuestionIds(List.of(questionId)).stream().map(this::toChoice).toList()
                : List.of();
        List<WrongNoteRubricItemView> rubric = note.getQuestion().getQuestionType() == QuestionType.DESCRIPTIVE
                || note.getQuestion().getQuestionType() == QuestionType.SCENARIO
                ? rubricRepository.findForQuestionIds(List.of(questionId)).stream().map(this::toRubricItem).toList()
                : List.of();
        ReviewSchedule schedule = scheduleRepository.findByQuestionId(questionId).orElse(null);
        return new WrongNoteDetailView(
                new WrongNoteQuestionView(questionId, note.getQuestion().getPromptMarkdown(), note.getQuestion().getQuestionType(),
                        note.getQuestion().getDifficulty(), note.getQuestion().getExplanationMarkdown(), choices),
                concepts.stream().map(this::toConcept).toList(),
                toLatestAttempt(note.getLastWrongAttempt()),
                toAnswer(answers, rubric),
                toState(note, schedule));
    }

    @Transactional(readOnly = true)
    public WrongNoteAttemptPageView attempts(long questionId, String cursor, int size) {
        if (!wrongNoteRepository.existsByQuestionId(questionId)) throw new WrongNoteNotFoundException();
        AttemptHistoryCursor decoded = AttemptHistoryCursor.decode(cursor);
        List<Attempt> attempts = decoded.at() == null
                ? attemptRepository.findQuestionHistoryFirst(questionId, PageRequest.of(0, size + 1))
                : attemptRepository.findQuestionHistoryAfter(questionId, decoded.at(), decoded.id(), PageRequest.of(0, size + 1));
        boolean hasNext = attempts.size() > size;
        List<Attempt> page = hasNext ? attempts.subList(0, size) : attempts;
        String next = hasNext ? AttemptHistoryCursor.encode(page.get(page.size() - 1)) : null;
        return new WrongNoteAttemptPageView(page.stream().map(this::toAttempt).toList(), next);
    }

    private WrongNoteListItemView toListItem(WrongNote note, List<QuestionConceptSummary> links, ReviewSchedule schedule, Map<Long, WrongAnswerAnalysisStatus> analysisStatuses) {
        Attempt lastWrongAttempt = note.getLastWrongAttempt();
        return new WrongNoteListItemView(
                note.getQuestion().getId(), note.getQuestion().getPromptMarkdown(), note.getQuestion().getQuestionType(), note.getQuestion().getDifficulty(),
                links.stream().map(this::toConcept).toList(), note.getWrongCount(), note.getLastWrongAt(), note.getStatus().name(),
                note.getReasonCategory(),
                lastWrongAttempt == null ? null : analysisStatuses.get(lastWrongAttempt.getId()),
                schedule == null ? null : schedule.getStatus(), schedule == null ? null : schedule.getStage(), schedule == null ? null : schedule.getDueAt());
    }

    private WrongNoteStateView toState(WrongNote note, ReviewSchedule schedule) {
        return new WrongNoteStateView(note.getStatus(), note.getWrongCount(), note.getFirstWrongAt(), note.getLastWrongAt(), note.getCauseNote(),
                note.getReasonCategory(),
                schedule == null ? null : schedule.getStatus(), schedule == null ? null : schedule.getStage(), schedule == null ? null : schedule.getDueAt());
    }

    private WrongNoteLatestAttemptView toLatestAttempt(Attempt attempt) {
        if (attempt == null) return null;
        return new WrongNoteLatestAttemptView(
                attempt.getId(),
                attempt.getQuizSession().getId(),
                attempt.getQuizSession().getSource().name(),
                attempt.getSelectedChoice() == null ? null : attempt.getSelectedChoice().getChoiceKey(),
                attempt.getSelectedChoice() == null ? null : attempt.getSelectedChoice().getContentMarkdown(),
                attempt.getAnswerText(),
                attempt.getGradingStatus(),
                attempt.getCorrect(),
                attempt.isReviewNeeded(),
                attempt.getAnsweredAt(),
                attempt.getGradedAt());
    }

    private WrongNoteAttemptView toAttempt(Attempt attempt) {
        return new WrongNoteAttemptView(attempt.getId(), attempt.getQuizSession().getId(), attempt.getQuizSession().getSource().name(),
                attempt.getSelectedChoice() == null ? null : attempt.getSelectedChoice().getChoiceKey(), attempt.getAnswerText(), attempt.getGradingStatus(), attempt.getCorrect(),
                attempt.isReviewNeeded(), attempt.getAnsweredAt(), attempt.getGradedAt(), attempt.getUpdatedAt());
    }

    private WrongNoteAnswerView toAnswer(List<QuestionAnswer> answers, List<WrongNoteRubricItemView> rubric) {
        var correctChoice = answers.stream()
                .filter(item -> item.getAnswerKind() == QuestionAnswerKind.CORRECT_CHOICE)
                .map(QuestionAnswer::getChoice)
                .filter(java.util.Objects::nonNull)
                .findFirst()
                .orElse(null);
        List<String> accepted = answers.stream()
                .filter(item -> item.getAnswerKind() == QuestionAnswerKind.ACCEPTED_TEXT)
                .map(QuestionAnswer::getAnswerText)
                .toList();
        String model = answers.stream()
                .filter(item -> item.getAnswerKind() == QuestionAnswerKind.MODEL_ANSWER)
                .map(QuestionAnswer::getAnswerText)
                .findFirst()
                .orElse(null);
        return new WrongNoteAnswerView(
                correctChoice == null ? null : correctChoice.getChoiceKey(),
                correctChoice == null ? null : correctChoice.getContentMarkdown(),
                accepted,
                model,
                rubric);
    }

    private WrongNoteRubricItemView toRubricItem(QuestionRubricItem item) {
        return new WrongNoteRubricItemView(item.getItemKey(), item.getPointMarkdown(), item.isRequired());
    }

    private WrongNoteChoiceView toChoice(QuestionChoice choice) {
        return new WrongNoteChoiceView(choice.getChoiceKey(), choice.getContentMarkdown(), choice.getRationaleMarkdown());
    }

    private Map<Long, List<QuestionConceptSummary>> groupedConcepts(List<Long> ids) {
        return conceptRepository.findSummariesForQuestionIds(ids).stream()
                .collect(Collectors.groupingBy(QuestionConceptSummary::questionId, LinkedHashMap::new, Collectors.toList()));
    }

    private WrongNoteListItemView.ConceptView toConcept(QuestionConceptSummary link) {
        return new WrongNoteListItemView.ConceptView(link.conceptId(), link.conceptSlug(), link.conceptTitle(),
                link.areaSlug(), link.areaName(), link.conceptLevel());
    }

}
