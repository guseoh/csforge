package com.guseoh.csforge.search.infrastructure;

import java.util.List;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SearchResultHighlighterTest {

    private final SearchResultHighlighter highlighter = new SearchResultHighlighter();

    @Test
    void removesDiagramDefinitionsAndHeadingsBeforeSelectingTheSearchContext() {
        String body = """
                ```csforge-viz
                {"title": "TCP internal metadata"}
                ```

                ### TCP 흐름 제어
                수신 가능 범위를 알립니다.
                """;

        assertThat(highlighter.snippet(null, body, List.of("TCP")))
                .isEqualTo("[[H]]TCP[[/H]] 흐름 제어 수신 가능 범위를 알립니다.");
    }
}
