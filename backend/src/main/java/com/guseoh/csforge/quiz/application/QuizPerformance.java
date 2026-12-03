package com.guseoh.csforge.quiz.application;

/** Quiz의 확정된 성과 집계와 정확도 의미를 표현하는 값 모델이다. */
public record QuizPerformance(
        long totalCount,
        long correctCount,
        long wrongCount,
        long unansweredCount,
        long selfCheckPendingCount) {

    public QuizPerformance {
        if (totalCount < 0 || correctCount < 0 || wrongCount < 0 || unansweredCount < 0 || selfCheckPendingCount < 0) {
            throw new IllegalArgumentException("Quiz performance counts cannot be negative");
        }
        if (totalCount != correctCount + wrongCount + unansweredCount + selfCheckPendingCount) {
            throw new IllegalArgumentException("Quiz performance counts must add up to totalCount");
        }
    }

    /** 채점이 끝난 문항 수다. 미답변은 채점 대상에서 빠졌어도 풀이 진행상 확정된 문항이므로 포함한다. */
    public long finalizedCount() {
        return correctCount + wrongCount + unansweredCount;
    }

    /** 정답·오답으로 판정된 문항 수다. 정확도의 분모이며 미답변과 자기채점 대기는 포함하지 않는다. */
    public long gradedCount() {
        return correctCount + wrongCount;
    }

    /** 판정된 답 가운데 정답 비율이다. 학습 진단 집계와 같은 기준으로, 풀지 않은 문항은 실력 지표에 섞지 않는다. */
    public Double accuracy() {
        long graded = gradedCount();
        return graded == 0 ? null : (double) correctCount / graded;
    }

    public Double accuracyPercent() {
        Double value = accuracy();
        return value == null ? null : value * 100.0;
    }
}
