package com.guseoh.csforge.review.application;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 기한 오래된 순 후보 문항을 주제별로 고르게 분산해 오늘의 복습 세트를 선정하는 컴포넌트이다.
 */
final class ReviewTopicDistributor {

    private static final String UNASSIGNED_TOPIC = "__unassigned__";

    private ReviewTopicDistributor() {
    }

    static List<Long> selectOldestAcrossTopics(
            List<Long> orderedCandidateIds,
            Map<Long, String> primaryTopicByQuestionId,
            int limit) {
        if (limit <= 0 || orderedCandidateIds.isEmpty()) {
            return List.of();
        }
        if (orderedCandidateIds.size() <= limit) {
            return List.copyOf(orderedCandidateIds);
        }

        Map<String, Deque<Long>> buckets = new LinkedHashMap<>();
        for (Long questionId : orderedCandidateIds) {
            String topicKey = primaryTopicByQuestionId.getOrDefault(questionId, UNASSIGNED_TOPIC);
            buckets.computeIfAbsent(topicKey, ignored -> new ArrayDeque<>()).addLast(questionId);
        }

        List<Long> selected = new ArrayList<>(limit);
        while (selected.size() < limit) {
            boolean progressed = false;
            for (Deque<Long> bucket : buckets.values()) {
                if (selected.size() >= limit) {
                    break;
                }
                Long next = bucket.pollFirst();
                if (next != null) {
                    selected.add(next);
                    progressed = true;
                }
            }
            if (!progressed) {
                break;
            }
        }
        return selected;
    }
}
