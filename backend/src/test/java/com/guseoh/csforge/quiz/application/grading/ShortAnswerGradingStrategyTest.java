package com.guseoh.csforge.quiz.application.grading;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.guseoh.csforge.question.domain.Question;
import com.guseoh.csforge.question.domain.QuestionDifficulty;
import com.guseoh.csforge.question.domain.QuestionType;
import com.guseoh.csforge.quiz.domain.Attempt;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 단답형 채점의 trim 및 대소문자 무시 exact-match 계약을 검증한다. */
class ShortAnswerGradingStrategyTest {

    private final ShortAnswerGradingStrategy gradingStrategy = new ShortAnswerGradingStrategy();

    @Test
    void trimsAndIgnoresCaseButStillRequiresAnExactMatch() {
        Question question = Question.createDraft("grading-contract", "Prompt", QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2, "Explanation");
        question.addAcceptedAnswer("Exact answer");

        assertTrue(grade(question, "  EXACT ANSWER  "));
        assertFalse(grade(question, "Exact"));
        assertFalse(grade(question, "Exact answer with extra text"));
    }

    @Test
    void normalizesSurroundingBackticksHyphensUnderscoresAndRepeatedSpaces() {
        Question question = Question.createDraft("grading-normalized", "Prompt", QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2, "Explanation");
        question.addAcceptedAnswer("REPEATABLE READ");

        assertTrue(grade(question, "`REPEATABLE READ`"));
        assertTrue(grade(question, "repeatable_read"));
        assertTrue(grade(question, "repeatable-read"));
        assertTrue(grade(question, "  `repeatable   read`  "));
        assertFalse(grade(question, "READ COMMITTED"));
        assertFalse(grade(question, "   "));
        assertFalse(grade(question, null));
    }

    @Test
    void keepsTheNumericSignWhileStillTreatingWordHyphensAsSeparators() {
        Question question = shortAnswer("grading-signed", "10000000, -128", "1000 0000, -128");

        assertTrue(grade(question, "10000000, -128"));
        assertTrue(grade(question, "10000000,-128"));
        assertTrue(grade(question, "10000000 , −128"));
        assertFalse(grade(question, "10000000, 128"));
        assertFalse(grade(question, "10000000 128"));

        Question compound = shortAnswer("grading-compound", "write back");
        assertTrue(grade(compound, "write-back"));
        assertTrue(grade(compound, "Write - back"));
    }

    @Test
    void treatsAUnitWrittenDirectlyAfterANumberLikeTheSpacedForm() {
        Question question = shortAnswer("grading-unit", "2 μs", "2us", "2 us");

        assertTrue(grade(question, "2μs"));
        assertTrue(grade(question, "2µs"));
        assertTrue(grade(question, "2 us"));
        assertFalse(grade(question, "20 μs"));
        assertFalse(grade(question, "-2 μs"));
    }

    private Question shortAnswer(String key, String... acceptedAnswers) {
        Question question = Question.createDraft(key, "Prompt", QuestionType.SHORT_ANSWER,
                QuestionDifficulty.LEVEL_2, "Explanation");
        for (String acceptedAnswer : acceptedAnswers) {
            question.addAcceptedAnswer(acceptedAnswer);
        }
        return question;
    }

    private boolean grade(Question question, String answer) {
        Attempt attempt = mock(Attempt.class);
        when(attempt.getAnswerText()).thenReturn(answer);
        return gradingStrategy.grade(question, attempt, List.copyOf(question.getAnswers())).correct();
    }
}
