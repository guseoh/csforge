package com.guseoh.csforge.question.domain;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * 서술형·시나리오 문제의 자기채점 기준 항목을 조회하는 리포지토리이다.
 */
public interface QuestionRubricItemRepository extends JpaRepository<QuestionRubricItem, Long> {

    @Query("""
            select item
            from QuestionRubricItem item
            where item.question.id in :questionIds
            order by item.question.id, item.displayOrder, item.id
            """)
    List<QuestionRubricItem> findForQuestionIds(@Param("questionIds") List<Long> questionIds);
}
