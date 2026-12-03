package com.guseoh.csforge.question.domain;

import com.fasterxml.jackson.annotation.JsonCreator;
import java.util.Locale;

/** 문항의 5단계 인지 난이도(Lv.1 입문 ~ Lv.5 실전)를 정의한다. */
public enum QuestionDifficulty {
    LEVEL_1(1, "Lv.1 입문"),
    LEVEL_2(2, "Lv.2 기본"),
    LEVEL_3(3, "Lv.3 응용"),
    LEVEL_4(4, "Lv.4 심화"),
    LEVEL_5(5, "Lv.5 실전");

    private final int rank;
    private final String label;

    QuestionDifficulty(int rank, String label) {
        this.rank = rank;
        this.label = label;
    }

    public int rank() {
        return rank;
    }

    public String label() {
        return label;
    }

    /** 정본 5단계 이름과 기존 3단계 별칭(EASY/MEDIUM/HARD)을 모두 안전하게 변환한다. */
    @JsonCreator
    public static QuestionDifficulty parse(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("difficulty가 비어 있습니다");
        }
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "LEVEL_1", "L1", "1" -> LEVEL_1;
            case "LEVEL_2", "L2", "2", "EASY" -> LEVEL_2;
            case "LEVEL_3", "L3", "3", "MEDIUM" -> LEVEL_3;
            case "LEVEL_4", "L4", "4" -> LEVEL_4;
            case "LEVEL_5", "L5", "5", "HARD" -> LEVEL_5;
            default -> throw new IllegalArgumentException("지원하지 않는 difficulty입니다: " + raw);
        };
    }
}
