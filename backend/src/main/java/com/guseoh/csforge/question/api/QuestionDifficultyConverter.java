package com.guseoh.csforge.question.api;

import com.guseoh.csforge.question.domain.QuestionDifficulty;
import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

/** 요청 파라미터의 문항 난이도 문자열(5단계 및 기존 3단계 별칭)을 QuestionDifficulty로 변환한다. */
@Component
public class QuestionDifficultyConverter implements Converter<String, QuestionDifficulty> {

    @Override
    public QuestionDifficulty convert(String source) {
        return QuestionDifficulty.parse(source);
    }
}
