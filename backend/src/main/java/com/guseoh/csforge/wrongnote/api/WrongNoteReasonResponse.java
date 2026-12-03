package com.guseoh.csforge.wrongnote.api;

import java.time.Instant;

import com.guseoh.csforge.wrongnote.domain.WrongReasonCategory;

/** 오답 원인 카테고리 저장 결과 응답 DTO이다. */
public record WrongNoteReasonResponse(WrongReasonCategory reasonCategory, Instant updatedAt) {
}
