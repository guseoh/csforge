package com.guseoh.csforge.question.domain;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/**
 * 서술형·시나리오 문제의 자기채점 기준 한 항목을 표현하는 도메인 엔티티이다.
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "question_rubric_item")
public class QuestionRubricItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private Question question;

    @Column(name = "item_key", nullable = false, length = 64)
    private String itemKey;

    @Column(name = "point_markdown", nullable = false, columnDefinition = "TEXT")
    private String pointMarkdown;

    @Column(nullable = false)
    private boolean required;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    QuestionRubricItem(
            Question question,
            String itemKey,
            String pointMarkdown,
            boolean required,
            int displayOrder) {
        this.question = question;
        this.itemKey = itemKey;
        this.pointMarkdown = pointMarkdown;
        this.required = required;
        this.displayOrder = displayOrder;
    }

    void reviseCanonicalContent(String pointMarkdown, boolean required, int displayOrder) {
        if (pointMarkdown == null || pointMarkdown.isBlank()) {
            throw new IllegalArgumentException("pointMarkdown is required");
        }
        if (displayOrder < 0) {
            throw new IllegalArgumentException("displayOrder must be non-negative");
        }
        this.pointMarkdown = pointMarkdown;
        this.required = required;
        this.displayOrder = displayOrder;
    }
}
