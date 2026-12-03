package com.guseoh.csforge.importcontent;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.guseoh.csforge.importcontent.application.CanonicalContentFile;
import com.guseoh.csforge.importcontent.infrastructure.ClasspathCanonicalContentSource;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.SerializationFeature;

/**
 * 정본 콘텐츠의 영역별 품질 지표를 계산해 {@code build/reports/content-quality.{json,md}}로 남기는 리포트 테스트다.
 *
 * <p>지표는 경고용이며 콘텐츠 보강 진척을 비교하는 기준이다. 차단 규칙은 별도 contract test가 담당한다.
 */
class ContentQualityReportTest {

    /** 코드 블록을 뺀 본문이 이보다 짧으면 개념 설명이 얇다고 본다(설계서 3.1 기준). */
    static final int THIN_CONCEPT_PROSE_CHARACTERS = 700;
    /** 해설이 이보다 짧으면 판단 근거가 부족한 후보로 본다. */
    static final int SHORT_EXPLANATION_CHARACTERS = 120;

    private static final Pattern FRONT_MATTER = Pattern.compile("\\A---\\R.*?\\R---\\R", Pattern.DOTALL);
    private static final Pattern FENCE = Pattern.compile("(?m)^```([^\\n`]*)\\R(.*?)^```", Pattern.DOTALL);
    private static final Pattern ASCII_DIAGRAM = Pattern.compile("[─│┌┐└┘├┤→←↓↑▶]|-->|\\+--|\\|\\s");
    private static final Pattern SVG_IMAGE = Pattern.compile("!\\[[^\\]]*]\\([^)]+\\.svg\\)");
    private static final Pattern FORMAL_ENDING = Pattern.compile("(합니다|습니다|입니다)\\.");
    private static final Pattern PLAIN_ENDING = Pattern.compile("(한다|이다|된다|있다|없다)\\.");
    private static final Pattern WHITESPACE = Pattern.compile("\\s");

    @Test
    void writesPerAreaContentQualityReport() throws IOException {
        Map<String, AreaMetrics> areas = new TreeMap<>();
        ObjectMapper objectMapper = new ObjectMapper();
        for (CanonicalContentFile file : new ClasspathCanonicalContentSource().load()) {
            String[] segments = file.path().split("/");
            if (segments.length < 3) {
                continue;
            }
            String area = segments[segments.length - 3];
            String source = new String(file.content(), StandardCharsets.UTF_8);
            if (file.path().endsWith(".md")) {
                areas.computeIfAbsent(area, AreaMetrics::new).addConcept(source);
            } else if (file.path().endsWith("/questions.json")) {
                AreaMetrics metrics = areas.computeIfAbsent(area, AreaMetrics::new);
                objectMapper.readTree(source).forEach(metrics::addQuestion);
            }
        }
        areas.values().removeIf(metrics -> metrics.concepts == 0);
        assertTrue(areas.size() >= 15, "Expected every canonical learning area in the report");

        Path reportDirectory = Path.of("build", "reports");
        Files.createDirectories(reportDirectory);
        List<Map<String, Object>> rows = areas.values().stream().map(AreaMetrics::toRow).toList();
        Files.writeString(reportDirectory.resolve("content-quality.json"),
                objectMapper.writer().with(SerializationFeature.INDENT_OUTPUT).writeValueAsString(rows));
        Files.writeString(reportDirectory.resolve("content-quality.md"), markdown(areas.values()));
        assertEquals(rows.size(), areas.size());
    }

    private static String markdown(Iterable<AreaMetrics> areas) {
        StringBuilder table = new StringBuilder("""
                # Content quality report

                Thin concept: prose without code under %d characters. Short explanation: under %d characters.

                | 영역 | 개념 | 얇은 개념 | 코드 블록 | 시각자료 없음 | ASCII 도식 | 문항 | 정답만 최장 / 객관식 | 해설 짧음 | 서술 rubric | 합니다체 / 이다체 |
                |---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
                """.formatted(THIN_CONCEPT_PROSE_CHARACTERS, SHORT_EXPLANATION_CHARACTERS));
        for (AreaMetrics metrics : areas) {
            table.append("| %s | %d | %d | %d | %d | %d | %d | %d / %d | %d | %d / %d | %d / %d |%n".formatted(
                    metrics.area, metrics.concepts, metrics.thinConcepts, metrics.codeBlocks, metrics.conceptsWithoutVisual,
                    metrics.asciiDiagrams, metrics.questions, metrics.correctOnlyLongest, metrics.multipleChoice,
                    metrics.shortExplanations, metrics.descriptiveWithRubric, metrics.descriptive,
                    metrics.formalSentences, metrics.plainSentences));
        }
        return table.toString();
    }

    /** 한 학습 영역의 누적 지표다. */
    private static final class AreaMetrics {
        private final String area;
        private int concepts;
        private int thinConcepts;
        private int codeBlocks;
        private int asciiDiagrams;
        private int conceptsWithoutVisual;
        private int formalSentences;
        private int plainSentences;
        private int questions;
        private int multipleChoice;
        private int correctOnlyLongest;
        private int shortExplanations;
        private int descriptive;
        private int descriptiveWithRubric;

        private AreaMetrics(String area) {
            this.area = area;
        }

        private void addConcept(String source) {
            concepts++;
            String body = FRONT_MATTER.matcher(source).replaceFirst("");
            StringBuilder prose = new StringBuilder();
            Matcher fence = FENCE.matcher(body);
            int cursor = 0;
            boolean hasVisualization = false;
            while (fence.find()) {
                prose.append(body, cursor, fence.start());
                cursor = fence.end();
                String language = fence.group(1).trim();
                if (language.equals("csforge-viz")) {
                    hasVisualization = true;
                } else if (language.isEmpty() || language.equals("text")) {
                    if (ASCII_DIAGRAM.matcher(fence.group(2)).find()) {
                        asciiDiagrams++;
                    }
                } else {
                    codeBlocks++;
                }
            }
            prose.append(body.substring(cursor));
            if (WHITESPACE.matcher(prose).replaceAll("").length() < THIN_CONCEPT_PROSE_CHARACTERS) {
                thinConcepts++;
            }
            if (!hasVisualization && !SVG_IMAGE.matcher(body).find()) {
                conceptsWithoutVisual++;
            }
            formalSentences += (int) FORMAL_ENDING.matcher(prose).results().count();
            plainSentences += (int) PLAIN_ENDING.matcher(prose).results().count();
        }

        private void addQuestion(JsonNode question) {
            questions++;
            if (question.path("explanationMarkdown").asString().length() < SHORT_EXPLANATION_CHARACTERS) {
                shortExplanations++;
            }
            String type = question.path("questionType").asString();
            if (type.equals("DESCRIPTIVE") || type.equals("SCENARIO")) {
                descriptive++;
                if (question.path("rubric").size() >= 2) {
                    descriptiveWithRubric++;
                }
            }
            JsonNode choices = question.path("choices");
            if (choices.isEmpty()) {
                return;
            }
            multipleChoice++;
            String correctKey = question.path("correctChoiceKey").asString();
            int correctLength = -1;
            int longestWrong = 0;
            List<Integer> wrongLengths = new ArrayList<>();
            for (JsonNode choice : choices) {
                int length = choice.path("content").asString().length();
                if (choice.path("key").asString().equals(correctKey)) {
                    correctLength = length;
                } else {
                    wrongLengths.add(length);
                    longestWrong = Math.max(longestWrong, length);
                }
            }
            if (!wrongLengths.isEmpty() && correctLength > longestWrong) {
                correctOnlyLongest++;
            }
        }

        private Map<String, Object> toRow() {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("area", area);
            row.put("concepts", concepts);
            row.put("thinConcepts", thinConcepts);
            row.put("codeBlocks", codeBlocks);
            row.put("conceptsWithoutVisual", conceptsWithoutVisual);
            row.put("asciiDiagrams", asciiDiagrams);
            row.put("questions", questions);
            row.put("multipleChoice", multipleChoice);
            row.put("correctOnlyLongest", correctOnlyLongest);
            row.put("shortExplanations", shortExplanations);
            row.put("descriptiveQuestions", descriptive);
            row.put("descriptiveWithRubric", descriptiveWithRubric);
            row.put("formalSentences", formalSentences);
            row.put("plainSentences", plainSentences);
            return row;
        }
    }
}
