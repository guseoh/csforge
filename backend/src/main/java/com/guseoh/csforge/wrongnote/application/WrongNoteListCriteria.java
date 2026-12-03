package com.guseoh.csforge.wrongnote.application;

import java.time.Instant;
import java.util.Objects;

import com.guseoh.csforge.question.domain.QuestionDifficulty;
import com.guseoh.csforge.wrongnote.domain.WrongNoteStatus;
import com.guseoh.csforge.wrongnote.domain.WrongReasonCategory;

/**
 * 오답 노트 목록 조회의 필터와 정렬 조건이다.
 */
public record WrongNoteListCriteria(
        String areaSlug,
        Long topicId,
        Short level,
        QuestionDifficulty difficulty,
        WrongNoteStatus status,
        WrongReasonCategory reasonCategory,
        WrongNoteReviewFilter reviewFilter,
        WrongNoteAnalysisFilter analysisFilter,
        WrongNoteSort sort,
        Instant now) {

    public WrongNoteListCriteria(
            String areaSlug,
            Long topicId,
            Short level,
            QuestionDifficulty difficulty,
            WrongNoteStatus status,
            WrongNoteReviewFilter reviewFilter,
            WrongNoteAnalysisFilter analysisFilter,
            WrongNoteSort sort) {
        this(areaSlug, topicId, level, difficulty, status, null, reviewFilter, analysisFilter, sort, null);
    }

    public WrongNoteListCriteria(
            String areaSlug,
            Long topicId,
            Short level,
            QuestionDifficulty difficulty,
            WrongNoteStatus status,
            WrongReasonCategory reasonCategory,
            WrongNoteReviewFilter reviewFilter,
            WrongNoteAnalysisFilter analysisFilter,
            WrongNoteSort sort) {
        this(areaSlug, topicId, level, difficulty, status, reasonCategory, reviewFilter, analysisFilter, sort, null);
    }

    public WrongNoteListCriteria at(Instant now) {
        return new WrongNoteListCriteria(
                areaSlug,
                topicId,
                level,
                difficulty,
                status,
                reasonCategory,
                reviewFilter,
                analysisFilter,
                sort,
                Objects.requireNonNull(now, "now is required"));
    }
}
