package com.guseoh.csforge.dashboard.infrastructure;

/** Quiz에 포함된 문항이 연결된 학습 영역과 주제 한 쌍이다. */
public record DashboardQuizTopicScopeProjection(long quizId, String areaName, String topicTitle) {
}
