package com.guseoh.csforge.wrongnote.api;

import com.guseoh.csforge.wrongnote.domain.WrongReasonCategory;

/** 오답 원인 카테고리 설정 또는 해제 요청 DTO이다. */
public record WrongNoteReasonRequest(WrongReasonCategory reasonCategory) {
}
