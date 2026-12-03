package com.guseoh.csforge.quiz.api;

/** 퀴즈 결과에서 서술형·시나리오 자기채점에 사용하는 채점 기준 항목 응답이다. */
public record QuizRubricItemResponse(
        String key,
        String pointMarkdown,
        boolean required) {
}
