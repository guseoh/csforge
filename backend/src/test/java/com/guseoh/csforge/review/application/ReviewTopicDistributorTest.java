package com.guseoh.csforge.review.application;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

/** 복습 세트 선정이 기한 오래된 순서를 유지하면서 주제를 고르게 분산하는지 검증한다. */
class ReviewTopicDistributorTest {

    @Test
    void distributesOverdueQuestionsAcrossTopicsInOldestOrder() {
        List<Long> candidates = List.of(1L, 2L, 3L, 4L, 5L, 6L);
        Map<Long, String> topics = Map.of(
                1L, "os:scheduling",
                2L, "os:scheduling",
                3L, "os:scheduling",
                4L, "db:isolation",
                5L, "db:isolation",
                6L, "network:http");

        List<Long> selected = ReviewTopicDistributor.selectOldestAcrossTopics(candidates, topics, 4);

        assertEquals(List.of(1L, 4L, 6L, 2L), selected);
    }

    @Test
    void returnsAllCandidatesWhenPoolDoesNotExceedLimit() {
        List<Long> candidates = List.of(10L, 20L);

        assertEquals(List.of(10L, 20L), ReviewTopicDistributor.selectOldestAcrossTopics(candidates, Map.of(), 15));
    }
}
