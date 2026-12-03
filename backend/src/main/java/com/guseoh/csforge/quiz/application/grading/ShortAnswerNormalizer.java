package com.guseoh.csforge.quiz.application.grading;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * 단답형 답안을 표기 차이만 제거하고 값의 의미(숫자 부호 등)는 보존하도록 정규화하는 규칙이다.
 */
final class ShortAnswerNormalizer {

    /** 글자·숫자 사이의 하이픈(write-back, 10-20)은 단어 구분자다. */
    private static final Pattern HYPHEN_BETWEEN_WORDS = Pattern.compile("(?<=[\\p{L}\\p{N}])-(?=[\\p{L}\\p{N}])");
    /** 숫자 앞이 아닌 하이픈은 문장 구분 기호다. 숫자 앞에 홀로 선 하이픈은 음수 부호로 보존한다. */
    private static final Pattern HYPHEN_NOT_SIGN = Pattern.compile("-(?!\\d)");
    /** 숫자 바로 뒤에 붙은 단위(2μs, 8비트)는 띄어 쓴 표기와 같게 본다. */
    private static final Pattern NUMBER_UNIT_BOUNDARY = Pattern.compile("(?<=\\d)(?=[\\p{L}%])");
    private static final Pattern SEPARATORS = Pattern.compile("[\\s_]+");
    private static final Pattern COMMA = Pattern.compile("\\s*,\\s*");

    private ShortAnswerNormalizer() {
    }

    static Optional<String> normalize(String answer) {
        if (answer == null || answer.isBlank()) {
            return Optional.empty();
        }
        // NFKC는 마이크로 기호(U+00B5)를 그리스 문자 μ로, 전각 문자를 반각으로 맞춘다.
        String value = Normalizer.normalize(answer, Normalizer.Form.NFKC).trim();
        if (value.length() >= 2 && value.startsWith("`") && value.endsWith("`")) {
            value = value.substring(1, value.length() - 1).trim();
        }
        value = value.replace('−', '-').toLowerCase(Locale.ROOT);
        value = HYPHEN_BETWEEN_WORDS.matcher(value).replaceAll(" ");
        value = HYPHEN_NOT_SIGN.matcher(value).replaceAll(" ");
        value = NUMBER_UNIT_BOUNDARY.matcher(value).replaceAll(" ");
        value = SEPARATORS.matcher(value).replaceAll(" ");
        value = COMMA.matcher(value).replaceAll(", ").trim();
        return value.isEmpty() ? Optional.empty() : Optional.of(value);
    }
}
