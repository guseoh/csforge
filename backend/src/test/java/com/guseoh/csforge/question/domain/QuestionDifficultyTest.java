package com.guseoh.csforge.question.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class QuestionDifficultyTest {

    @Test
    void parsesFiveCanonicalLevelsAndLegacyAliases() {
        assertThat(QuestionDifficulty.parse("LEVEL_1")).isEqualTo(QuestionDifficulty.LEVEL_1);
        assertThat(QuestionDifficulty.parse("LEVEL_2")).isEqualTo(QuestionDifficulty.LEVEL_2);
        assertThat(QuestionDifficulty.parse("LEVEL_3")).isEqualTo(QuestionDifficulty.LEVEL_3);
        assertThat(QuestionDifficulty.parse("LEVEL_4")).isEqualTo(QuestionDifficulty.LEVEL_4);
        assertThat(QuestionDifficulty.parse("LEVEL_5")).isEqualTo(QuestionDifficulty.LEVEL_5);

        assertThat(QuestionDifficulty.parse("EASY")).isEqualTo(QuestionDifficulty.LEVEL_2);
        assertThat(QuestionDifficulty.parse("MEDIUM")).isEqualTo(QuestionDifficulty.LEVEL_3);
        assertThat(QuestionDifficulty.parse("HARD")).isEqualTo(QuestionDifficulty.LEVEL_5);
        assertThat(QuestionDifficulty.parse("l1")).isEqualTo(QuestionDifficulty.LEVEL_1);
    }

    @Test
    void rejectsUnknownDifficulty() {
        assertThatThrownBy(() -> QuestionDifficulty.parse("EXTREME"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
