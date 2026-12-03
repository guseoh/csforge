package com.guseoh.csforge.wrongnote.application;

import java.time.Instant;

import com.guseoh.csforge.wrongnote.domain.WrongReasonCategory;

/** 오답 원인 카테고리 저장 유스케이스 결과 모델이다. */
public record WrongNoteReasonView(WrongReasonCategory reasonCategory, Instant updatedAt) {
}
