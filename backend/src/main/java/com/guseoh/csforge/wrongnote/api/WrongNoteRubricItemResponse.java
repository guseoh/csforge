package com.guseoh.csforge.wrongnote.api;

/** 오답 상세에서 서술형·시나리오 비교에 사용하는 채점 기준 항목 HTTP 응답이다. */
public record WrongNoteRubricItemResponse(
        String key,
        String pointMarkdown,
        boolean required) {
}
