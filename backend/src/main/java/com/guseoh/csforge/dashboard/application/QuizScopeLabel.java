package com.guseoh.csforge.dashboard.application;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Quiz에 포함된 문항의 영역·주제로 사람이 읽는 범위 이름을 만든다.
 *
 * <p>한 주제면 "운영체제 · 스케줄링", 한 영역의 여러 주제면 "운영체제 · 주제 3개", 여러 영역이면 "운영체제 외 2개 영역"이다.
 */
final class QuizScopeLabel {

    private QuizScopeLabel() {
    }

    record AreaTopic(String areaName, String topicTitle) {
    }

    static String describe(Collection<AreaTopic> scopes) {
        Set<String> areas = new LinkedHashSet<>();
        Set<AreaTopic> topics = new LinkedHashSet<>(scopes);
        scopes.forEach(scope -> areas.add(scope.areaName()));
        if (areas.isEmpty()) {
            return null;
        }
        String firstArea = areas.iterator().next();
        if (areas.size() > 1) {
            return firstArea + " 외 " + (areas.size() - 1) + "개 영역";
        }
        if (topics.size() == 1) {
            return firstArea + " · " + topics.iterator().next().topicTitle();
        }
        return firstArea + " · 주제 " + topics.size() + "개";
    }
}
