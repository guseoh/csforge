package com.guseoh.csforge.publiccontent.api;

import java.util.List;

import com.guseoh.csforge.learning.application.ConceptSearchCriteria;
import com.guseoh.csforge.learning.application.ConceptSort;
import com.guseoh.csforge.publiccontent.application.PublicLearningQueryService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 읽기 전용 공개 커리큘럼 HTTP 계약을 제공한다. */
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicLearningController {

    // 공개 응답의 의미나 JSON 계약이 바뀌면 rolling 배포 전에 이 버전을 올린다.
    private static final String CONCEPT_REPRESENTATION = "public-concept-json-v1";

    private final PublicLearningQueryService service;

    @GetMapping("/learning-areas")
    public List<PublicAreaSummaryResponse> areas() {
        return service.areas().stream().map(PublicAreaSummaryResponse::from).toList();
    }

    @GetMapping("/learning-areas/{areaSlug}")
    public PublicAreaDetailResponse area(@PathVariable String areaSlug) {
        return PublicAreaDetailResponse.from(service.area(areaSlug));
    }

    @GetMapping("/learning-areas/{areaSlug}/outline")
    public PublicConceptPageResponse outline(@PathVariable String areaSlug,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "100") int size) {
        return PublicConceptPageResponse.from(service.outline(areaSlug, page, size));
    }

    @GetMapping("/concepts")
    public PublicConceptPageResponse concepts(@RequestParam(required = false) String area,
            @RequestParam(required = false) Long topic, @RequestParam(required = false) Short level,
            @RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size, @RequestParam(defaultValue = "CURRICULUM") String sort) {
        return PublicConceptPageResponse.from(service.concepts(new ConceptSearchCriteria(
                area, topic, level, null, null, q, page, size, ConceptSort.from(sort))));
    }

    @GetMapping(value = "/concepts/{conceptId}", produces = MediaType.APPLICATION_JSON_VALUE)
    public PublicConceptDetailResponse concept(@PathVariable long conceptId,
            HttpServletRequest request, HttpServletResponse response) {
        if (!PublicReadCachePaths.matches(request)) {
            return PublicConceptDetailResponse.from(service.concept(conceptId));
        }
        var detail = service.versionedConcept(conceptId, version -> {
            String tag = "W/\"" + CONCEPT_REPRESENTATION + "-" + conceptId + "-"
                    + version.generation() + "-" + version.revision() + "\"";
            request.setAttribute(PublicReadCacheFilter.SNAPSHOT_TAG, tag);
            // 세션을 갱신하거나 쿠키를 내보낼 수 있는 요청은 필터가 전체 응답을 확인한 뒤 재검증한다.
            return request.getRequestedSessionId() == null && request.getHeader(HttpHeaders.AUTHORIZATION) == null
                    && !response.containsHeader(HttpHeaders.SET_COOKIE)
                    && PublicReadCacheFilter.matchesSnapshotTag(request, tag);
        });
        if (detail.isEmpty()) {
            response.setStatus(HttpServletResponse.SC_NOT_MODIFIED);
            return null;
        }
        return PublicConceptDetailResponse.from(detail.orElseThrow());
    }
}
