package com.guseoh.csforge.quiz.application.grading;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionAnswer;
import com.guseoh.csforge.question.domain.QuestionAnswerKind;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.quiz.domain.Attempt;

/**
 * 단답형 답안을 표기 차이만 정규화한 뒤 허용 답안과 비교해 자동 채점하는 전략이다.
 */
@Component
public class ShortAnswerGradingStrategy implements QuestionGradingStrategy {

    @Override
    public boolean supports(Question question) {
        return question.getQuestionType() == QuestionType.SHORT_ANSWER;
    }

    @Override
    public GradeDecision grade(Question question, Attempt attempt, List<QuestionAnswer> answers) {
        Optional<String> submitted = ShortAnswerNormalizer.normalize(attempt.getAnswerText());
        boolean correct = submitted.isPresent() && answers.stream()
                .filter(answer -> answer.getAnswerKind() == QuestionAnswerKind.ACCEPTED_TEXT)
                .map(QuestionAnswer::getAnswerText)
                .map(ShortAnswerNormalizer::normalize)
                .flatMap(Optional::stream)
                .anyMatch(submitted.get()::equals);
        return new GradeDecision(GradeKind.AUTOMATIC, correct);
    }
}
