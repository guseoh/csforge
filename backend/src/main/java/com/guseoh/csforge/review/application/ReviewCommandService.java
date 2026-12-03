package com.guseoh.csforge.review.application;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionConceptRepository;
import com.guseoh.csforge.question.domain.QuestionConceptSummary;
import com.guseoh.csforge.importcontent.application.ContentImportGuard;
import com.guseoh.csforge.question.domain.QuestionRepository;
import com.guseoh.csforge.quiz.application.QuizCreatedResult;
import com.guseoh.csforge.quiz.application.QuizCreationIdentity;
import com.guseoh.csforge.quiz.application.QuizSessionCreator;
import com.guseoh.csforge.quiz.domain.QuizSessionSource;
import com.guseoh.csforge.review.domain.ReviewSchedule;
import com.guseoh.csforge.review.domain.ReviewScheduleRepository;
import com.guseoh.csforge.review.domain.ReviewScheduleStatus;
import com.guseoh.csforge.review.infrastructure.ReviewScheduleSearchRepository;

/**
 * 복습 일정 생성과 REVIEW source 퀴즈 시작을 처리한다.
 */
@Service
@RequiredArgsConstructor
public class ReviewCommandService {

    private static final long UPCOMING_WINDOW_SECONDS = 604_800L;
    private static final int DISTRIBUTION_POOL_MULTIPLIER = 4;
    private static final int MAX_DISTRIBUTION_POOL = 200;

    private final ReviewScheduleRepository scheduleRepository;
    private final ReviewScheduleSearchRepository scheduleSearchRepository;
    private final QuestionRepository questionRepository;
    private final QuestionConceptRepository questionConceptRepository;
    private final QuizSessionCreator sessionCreator;
    private final Clock clock;
    private final ContentImportGuard contentImportGuard;

    @Transactional
    public ReviewScheduledView schedule(long questionId) {
        contentImportGuard.acquire();
        Instant now = Instant.now(clock);
        ReviewSchedule schedule = scheduleRepository.findByQuestionId(questionId).orElseGet(() -> {
            Question question = questionRepository.findById(questionId)
                    .orElseThrow(ReviewQuestionNotFoundException::new);
            return ReviewSchedule.start(question, null, now);
        });
        schedule.scheduleFromFirstStage(now);
        scheduleRepository.save(schedule);
        return new ReviewScheduledView(schedule.getQuestionId(), schedule.getStatus(), schedule.getStage(), schedule.getDueAt());
    }

    @Transactional
    public QuizCreatedResult createQuiz(ReviewQuizSetupCommand command) {
        return createQuiz(command, null);
    }

    @Transactional
    public QuizCreatedResult createQuiz(ReviewQuizSetupCommand command, UUID requestId) {
        QuizCreationIdentity creationIdentity = QuizCreationIdentity.forRequest(requestId, "review", command.toString());
        var existing = sessionCreator.findExisting(creationIdentity);
        if (existing.isPresent()) return existing.orElseThrow();

        Instant now = Instant.now(clock);
        List<Long> questionIds;
        if (command.hasFiltersOrUpcoming()) {
            Instant cutoff = command.includeUpcoming() ? now.plusSeconds(UPCOMING_WINDOW_SECONDS) : now;
            questionIds = scheduleSearchRepository.findEligibleQuestionIds(command, cutoff);
        } else {
            int poolSize = Math.min(Math.max(command.count() * DISTRIBUTION_POOL_MULTIPLIER, command.count()), MAX_DISTRIBUTION_POOL);
            List<Long> candidates = scheduleRepository.findEligibleQuestionIds(
                    ReviewScheduleStatus.SCHEDULED,
                    now,
                    PageRequest.of(0, poolSize));
            questionIds = distributeByTopic(candidates, command.count());
        }
        if (questionIds.isEmpty()) throw new NoDueReviewsException();
        return sessionCreator.create(questionIds, now, null, QuizSessionSource.REVIEW, creationIdentity);
    }

    private List<Long> distributeByTopic(List<Long> candidates, int limit) {
        if (candidates.size() <= limit) {
            return candidates;
        }
        Map<Long, String> primaryTopicByQuestionId = new LinkedHashMap<>();
        for (QuestionConceptSummary summary : questionConceptRepository.findSummariesForQuestionIds(candidates)) {
            primaryTopicByQuestionId.putIfAbsent(
                    summary.questionId(),
                    summary.areaSlug() + ":" + summary.topicSlug());
        }
        return ReviewTopicDistributor.selectOldestAcrossTopics(candidates, primaryTopicByQuestionId, limit);
    }
}
