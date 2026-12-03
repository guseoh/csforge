package com.guseoh.csforge.importcontent.validation;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** 시뮬레이션 키트 v2 선언(family·preset·params·checkpoint)의 스키마와 안전 범위를 검증한다. */
final class SimulationV2Validator {

    private static final Pattern UNSAFE_TEXT = Pattern.compile("[<>\\x00-\\x1f]|javascript:|data:", Pattern.CASE_INSENSITIVE);
    private static final Pattern HEX_4_OR_8 = Pattern.compile("^[0-9A-Fa-f]{4}([0-9A-Fa-f]{4})?$");
    private static final Set<String> TOP_LEVEL_REQUIRED = Set.of("version", "family", "preset", "title", "description", "params");
    private static final Set<String> TOP_LEVEL_ALLOWED = Set.of("version", "family", "preset", "title", "description", "params", "checkpoint");
    private static final Set<String> CPU_POLICIES = Set.of("FCFS", "SJF", "RR", "PRIORITY");
    private static final Set<String> CACHE_POLICIES = Set.of("LRU", "FIFO", "LFU");
    private static final Set<String> ISOLATION_SCENARIOS = Set.of("non-repeatable-read", "phantom-read", "lost-update");
    private static final Set<String> ISOLATION_LEVELS = Set.of("READ_COMMITTED", "REPEATABLE_READ", "SERIALIZABLE");

    private SimulationV2Validator() {
    }

    static boolean isValid(Map<?, ?> data) {
        if (!data.keySet().containsAll(TOP_LEVEL_REQUIRED) || !TOP_LEVEL_ALLOWED.containsAll(data.keySet())) {
            return false;
        }
        if (!text(data.get("title"), 100) || !text(data.get("description"), 600)) {
            return false;
        }
        if (!(data.get("family") instanceof String family) || !(data.get("preset") instanceof String preset)) {
            return false;
        }
        if (!(data.get("params") instanceof Map<?, ?> params)) {
            return false;
        }
        if (data.containsKey("checkpoint") && !validCheckpoint(data.get("checkpoint"))) {
            return false;
        }
        if ("diagram".equals(family)) {
            return DeclarativeDiagramV2Validator.isValid(preset, params);
        }
        return switch (family + ":" + preset) {
            case "timeline:cpu-scheduling" -> validCpuScheduling(params);
            case "bits-memory:twos-complement" -> validTwosComplement(params);
            case "bits-memory:binary-hex" -> validBinaryHex(params);
            case "bits-memory:endianness" -> validEndianness(params);
            case "structure:cache-eviction" -> validCacheEviction(params);
            case "structure:dp-table" -> validDpTable(params);
            case "compare:isolation-levels" -> validIsolationLevels(params);
            default -> false;
        };
    }

    private static boolean validCheckpoint(Object value) {
        if (!(value instanceof Map<?, ?> map)) {
            return false;
        }
        return map.keySet().equals(Set.of("prompt", "answer"))
                && text(map.get("prompt"), 240)
                && text(map.get("answer"), 400);
    }

    private static boolean validCpuScheduling(Map<?, ?> params) {
        Set<String> required = Set.of("policies", "quantum", "jobs");
        Set<String> allowed = Set.of("policies", "defaultPolicy", "quantum", "jobs");
        if (!params.keySet().containsAll(required) || !allowed.containsAll(params.keySet())) {
            return false;
        }
        if (!(params.get("policies") instanceof List<?> policies) || policies.isEmpty() || policies.size() > 4) {
            return false;
        }
        if (!policies.stream().allMatch(p -> p instanceof String s && CPU_POLICIES.contains(s))) {
            return false;
        }
        if (params.containsKey("defaultPolicy")) {
            Object dp = params.get("defaultPolicy");
            if (!(dp instanceof String s) || !CPU_POLICIES.contains(s) || !policies.contains(s)) {
                return false;
            }
        }
        if (!(params.get("quantum") instanceof Map<?, ?> quantum)
                || !quantum.keySet().equals(Set.of("default", "min", "max"))) {
            return false;
        }
        if (!integer(quantum.get("min"), 1, 50)
                || !integer(quantum.get("max"), 1, 50)
                || !integer(quantum.get("default"), 1, 50)) {
            return false;
        }
        long qMin = ((Number) quantum.get("min")).longValue();
        long qMax = ((Number) quantum.get("max")).longValue();
        long qDefault = ((Number) quantum.get("default")).longValue();
        if (qMin > qDefault || qDefault > qMax) {
            return false;
        }
        if (!(params.get("jobs") instanceof List<?> jobs) || jobs.size() < 2 || jobs.size() > 6) {
            return false;
        }
        Set<String> jobAllowed = Set.of("id", "burst", "arrival", "priority");
        for (Object item : jobs) {
            if (!(item instanceof Map<?, ?> job)
                    || !job.keySet().containsAll(Set.of("id", "burst"))
                    || !jobAllowed.containsAll(job.keySet())) {
                return false;
            }
            if (!text(job.get("id"), 8) || !integer(job.get("burst"), 1, 50)) {
                return false;
            }
            if (job.containsKey("arrival") && !integer(job.get("arrival"), 0, 50)) {
                return false;
            }
            if (job.containsKey("priority") && !integer(job.get("priority"), 1, 10)) {
                return false;
            }
        }
        return true;
    }

    private static boolean validTwosComplement(Map<?, ?> params) {
        Set<String> required = Set.of("bits", "initialA");
        Set<String> allowed = Set.of("bits", "initialA", "initialB");
        if (!params.keySet().containsAll(required) || !allowed.containsAll(params.keySet())) {
            return false;
        }
        if (!integer(params.get("bits"), 8, 8) || !integer(params.get("initialA"), -128, 127)) {
            return false;
        }
        return !params.containsKey("initialB") || integer(params.get("initialB"), -128, 127);
    }

    private static boolean validBinaryHex(Map<?, ?> params) {
        Set<String> required = Set.of("width", "initialValue");
        Set<String> allowed = Set.of("width", "initialValue", "presets");
        if (!params.keySet().containsAll(required) || !allowed.containsAll(params.keySet())) {
            return false;
        }
        if (!validBitWidth(params.get("width"))) {
            return false;
        }
        long width = ((Number) params.get("width")).longValue();
        long maxVal = width == 8 ? 255 : 65535;
        if (!integer(params.get("initialValue"), 0, maxVal)) {
            return false;
        }
        if (params.containsKey("presets")) {
            if (!(params.get("presets") instanceof List<?> presets) || presets.isEmpty() || presets.size() > 4) {
                return false;
            }
            Set<String> presetAllowed = Set.of("label", "value", "width");
            for (Object item : presets) {
                if (!(item instanceof Map<?, ?> preset)
                        || !preset.keySet().containsAll(Set.of("label", "value"))
                        || !presetAllowed.containsAll(preset.keySet())) {
                    return false;
                }
                if (!text(preset.get("label"), 24)) {
                    return false;
                }
                long presetWidth = width;
                if (preset.containsKey("width")) {
                    if (!validBitWidth(preset.get("width"))) {
                        return false;
                    }
                    presetWidth = ((Number) preset.get("width")).longValue();
                }
                long presetMax = presetWidth == 8 ? 255 : 65535;
                if (!integer(preset.get("value"), 0, presetMax)) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean validBitWidth(Object value) {
        return integer(value, 8, 8) || integer(value, 16, 16);
    }

    private static boolean validEndianness(Map<?, ?> params) {
        Set<String> required = Set.of("valueHex");
        Set<String> allowed = Set.of("valueHex", "baseAddress", "presets");
        if (!params.keySet().containsAll(required) || !allowed.containsAll(params.keySet())) {
            return false;
        }
        if (!(params.get("valueHex") instanceof String hex) || !HEX_4_OR_8.matcher(hex).matches()) {
            return false;
        }
        if (params.containsKey("baseAddress") && !integer(params.get("baseAddress"), 0, 65535)) {
            return false;
        }
        if (params.containsKey("presets")) {
            if (!(params.get("presets") instanceof List<?> presets) || presets.isEmpty() || presets.size() > 4) {
                return false;
            }
            for (Object item : presets) {
                if (!(item instanceof Map<?, ?> preset) || !preset.keySet().equals(Set.of("label", "valueHex"))) {
                    return false;
                }
                if (!text(preset.get("label"), 24)
                        || !(preset.get("valueHex") instanceof String pHex)
                        || !HEX_4_OR_8.matcher(pHex).matches()) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean validCacheEviction(Map<?, ?> params) {
        Set<String> required = Set.of("capacity", "policies", "sequence");
        Set<String> allowed = Set.of("capacity", "policies", "defaultPolicy", "sequence");
        if (!params.keySet().containsAll(required) || !allowed.containsAll(params.keySet())) {
            return false;
        }
        if (!integer(params.get("capacity"), 2, 6)) {
            return false;
        }
        if (!(params.get("policies") instanceof List<?> policies) || policies.isEmpty() || policies.size() > 3) {
            return false;
        }
        if (!policies.stream().allMatch(p -> p instanceof String s && CACHE_POLICIES.contains(s))) {
            return false;
        }
        if (params.containsKey("defaultPolicy")) {
            Object dp = params.get("defaultPolicy");
            if (!(dp instanceof String s) || !CACHE_POLICIES.contains(s) || !policies.contains(s)) {
                return false;
            }
        }
        if (!(params.get("sequence") instanceof List<?> seq) || seq.size() < 3 || seq.size() > 16) {
            return false;
        }
        return seq.stream().allMatch(item -> text(item, 8));
    }

    private static boolean validDpTable(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("capacity", "items"))) {
            return false;
        }
        if (!integer(params.get("capacity"), 1, 12)) {
            return false;
        }
        if (!(params.get("items") instanceof List<?> items) || items.size() < 2 || items.size() > 5) {
            return false;
        }
        for (Object entry : items) {
            if (!(entry instanceof Map<?, ?> item) || !item.keySet().equals(Set.of("name", "weight", "value"))) {
                return false;
            }
            if (!text(item.get("name"), 16)
                    || !integer(item.get("weight"), 1, 12)
                    || !integer(item.get("value"), 1, 99)) {
                return false;
            }
        }
        return true;
    }

    private static boolean validIsolationLevels(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("scenario", "levels"))) {
            return false;
        }
        if (!(params.get("scenario") instanceof String scenario) || !ISOLATION_SCENARIOS.contains(scenario)) {
            return false;
        }
        if (!(params.get("levels") instanceof List<?> levels) || levels.size() != 2) {
            return false;
        }
        return levels.stream().allMatch(l -> l instanceof String s && ISOLATION_LEVELS.contains(s));
    }

    static boolean text(Object value, int maxLength) {
        return value instanceof String text && !text.isBlank() && text.length() <= maxLength
                && !UNSAFE_TEXT.matcher(text).find();
    }

    static boolean integer(Object value, long min, long max) {
        if (!(value instanceof Number number)) return false;
        double numeric = number.doubleValue();
        return Double.isFinite(numeric) && numeric == Math.rint(numeric) && numeric >= min && numeric <= max;
    }
}
