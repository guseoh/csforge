package com.guseoh.csforge.wrongnote.application;

/** 오답 상세에서 서술형·시나리오 비교에 사용하는 채점 기준 항목 모델이다. */
public record WrongNoteRubricItemView(
        String key,
        String pointMarkdown,
        boolean required) {
}
