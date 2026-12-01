package com.guseoh.csforge.learning.domain;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** 북마크 분류 연결은 Concept ID당 최대 하나만 보관한다. */
public interface BookmarkCategoryAssignmentRepository extends JpaRepository<BookmarkCategoryAssignment, Long> {

    @Query("""
            select assignment.category.id as categoryId, count(assignment) as bookmarkCount
            from BookmarkCategoryAssignment assignment
            join ConceptProgress progress on progress.conceptId = assignment.conceptId
            join progress.concept concept
            where progress.bookmarked = true and concept.status = :status
                and concept.topic.active = true and concept.topic.learningArea.active = true
            group by assignment.category.id
            """)
    List<CategoryCount> countVisibleBookmarks(ContentStatus status);

    interface CategoryCount {
        long getCategoryId();

        long getBookmarkCount();
    }
}
