package com.guseoh.csforge.dashboard.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import org.junit.jupiter.api.Test;

/** 최근 Quiz 범위 이름이 문항의 영역·주제 분포를 사람이 읽는 말로 요약하는지 검증한다. */
class QuizScopeLabelTest {

    private static QuizScopeLabel.AreaTopic scope(String area, String topic) {
        return new QuizScopeLabel.AreaTopic(area, topic);
    }

    @Test
    void namesTheTopicWhenEveryQuestionSharesIt() {
        assertEquals("운영체제 · 스케줄링", QuizScopeLabel.describe(List.of(scope("운영체제", "스케줄링"), scope("운영체제", "스케줄링"))));
    }

    @Test
    void countsTopicsWithinOneArea() {
        assertEquals("운영체제 · 주제 2개", QuizScopeLabel.describe(List.of(scope("운영체제", "스케줄링"), scope("운영체제", "스레드"))));
    }

    @Test
    void countsOtherAreasWhenQuestionsSpanAreas() {
        assertEquals("운영체제 외 2개 영역", QuizScopeLabel.describe(List.of(
                scope("운영체제", "스케줄링"), scope("Java", "동시성"), scope("Security", "세션"))));
    }

    @Test
    void returnsNullWithoutLinkedConcepts() {
        assertNull(QuizScopeLabel.describe(List.of()));
    }
}
