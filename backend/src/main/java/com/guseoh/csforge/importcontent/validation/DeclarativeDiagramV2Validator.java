package com.guseoh.csforge.importcontent.validation;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 선언형 구조 도식(diagram 패밀리 6종)의 스키마와 참조 무결성을 검증한다. */
final class DeclarativeDiagramV2Validator {

    private static final Set<String> TONES = Set.of("neutral", "primary", "success", "warning", "danger");
    private static final Set<String> SEQUENCE_KINDS = Set.of("request", "response", "async", "self");
    private static final Set<String> FLOW_DIRECTIONS = Set.of("horizontal", "vertical");

    private DeclarativeDiagramV2Validator() {
    }

    static boolean isValid(String preset, Map<?, ?> params) {
        return switch (preset) {
            case "sequence" -> validSequence(params);
            case "architecture" -> validArchitecture(params);
            case "state-machine" -> validStateMachine(params);
            case "flow" -> validFlow(params);
            case "memory-layout" -> validMemoryLayout(params);
            case "compare-grid" -> validCompareGrid(params);
            default -> false;
        };
    }

    private static boolean validSequence(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("participants", "steps"))) {
            return false;
        }
        if (!(params.get("participants") instanceof List<?> participants)
                || participants.size() < 2 || participants.size() > 6) {
            return false;
        }
        Set<String> participantIds = new HashSet<>();
        Set<String> participantAllowed = Set.of("id", "label", "role", "tone");
        for (Object item : participants) {
            if (!(item instanceof Map<?, ?> p)
                    || !p.keySet().containsAll(Set.of("id", "label"))
                    || !participantAllowed.containsAll(p.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(p.get("id"), 16) || !SimulationV2Validator.text(p.get("label"), 28)) {
                return false;
            }
            if (!participantIds.add((String) p.get("id"))) {
                return false;
            }
            if (p.containsKey("role") && !SimulationV2Validator.text(p.get("role"), 24)) {
                return false;
            }
            if (p.containsKey("tone") && !validTone(p.get("tone"))) {
                return false;
            }
        }
        if (!(params.get("steps") instanceof List<?> steps) || steps.size() < 2 || steps.size() > 12) {
            return false;
        }
        Set<String> stepAllowed = Set.of("from", "to", "label", "detail", "kind", "tone");
        for (Object item : steps) {
            if (!(item instanceof Map<?, ?> s)
                    || !s.keySet().containsAll(Set.of("from", "to", "label"))
                    || !stepAllowed.containsAll(s.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(s.get("from"), 16)
                    || !SimulationV2Validator.text(s.get("to"), 16)
                    || !SimulationV2Validator.text(s.get("label"), 48)) {
                return false;
            }
            if (!participantIds.contains(s.get("from")) || !participantIds.contains(s.get("to"))) {
                return false;
            }
            if (s.containsKey("detail") && !SimulationV2Validator.text(s.get("detail"), 140)) {
                return false;
            }
            if (s.containsKey("kind") && (!(s.get("kind") instanceof String k) || !SEQUENCE_KINDS.contains(k))) {
                return false;
            }
            if (s.containsKey("tone") && !validTone(s.get("tone"))) {
                return false;
            }
        }
        return true;
    }

    private static boolean validArchitecture(Map<?, ?> params) {
        if (!params.keySet().contains("layers") || !Set.of("layers", "flows").containsAll(params.keySet())) {
            return false;
        }
        if (!(params.get("layers") instanceof List<?> layers) || layers.size() < 2 || layers.size() > 6) {
            return false;
        }
        Set<String> layerIds = new HashSet<>();
        Set<String> nodeIds = new HashSet<>();
        Set<String> layerAllowed = Set.of("id", "title", "subtitle", "tone", "nodes");
        Set<String> nodeAllowed = Set.of("id", "label", "detail", "badge", "tone");
        for (Object layerObj : layers) {
            if (!(layerObj instanceof Map<?, ?> layer)
                    || !layer.keySet().containsAll(Set.of("id", "title", "nodes"))
                    || !layerAllowed.containsAll(layer.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(layer.get("id"), 16) || !SimulationV2Validator.text(layer.get("title"), 40)) {
                return false;
            }
            if (!layerIds.add((String) layer.get("id"))) {
                return false;
            }
            if (layer.containsKey("subtitle") && !SimulationV2Validator.text(layer.get("subtitle"), 60)) {
                return false;
            }
            if (layer.containsKey("tone") && !validTone(layer.get("tone"))) {
                return false;
            }
            if (!(layer.get("nodes") instanceof List<?> nodes) || nodes.isEmpty() || nodes.size() > 6) {
                return false;
            }
            for (Object nodeObj : nodes) {
                if (!(nodeObj instanceof Map<?, ?> node)
                        || !node.keySet().containsAll(Set.of("id", "label"))
                        || !nodeAllowed.containsAll(node.keySet())) {
                    return false;
                }
                if (!SimulationV2Validator.text(node.get("id"), 16) || !SimulationV2Validator.text(node.get("label"), 36)) {
                    return false;
                }
                if (!nodeIds.add((String) node.get("id"))) {
                    return false;
                }
                if (node.containsKey("detail") && !SimulationV2Validator.text(node.get("detail"), 80)) {
                    return false;
                }
                if (node.containsKey("badge") && !SimulationV2Validator.text(node.get("badge"), 20)) {
                    return false;
                }
                if (node.containsKey("tone") && !validTone(node.get("tone"))) {
                    return false;
                }
            }
        }
        Set<String> allIds = new HashSet<>(layerIds);
        allIds.addAll(nodeIds);
        if (params.containsKey("flows")) {
            if (!(params.get("flows") instanceof List<?> flows) || flows.size() > 8) {
                return false;
            }
            Set<String> flowAllowed = Set.of("from", "to", "label", "tone");
            for (Object flowObj : flows) {
                if (!(flowObj instanceof Map<?, ?> flow)
                        || !flow.keySet().containsAll(Set.of("from", "to"))
                        || !flowAllowed.containsAll(flow.keySet())) {
                    return false;
                }
                if (!SimulationV2Validator.text(flow.get("from"), 16) || !SimulationV2Validator.text(flow.get("to"), 16)) {
                    return false;
                }
                if (!allIds.contains(flow.get("from")) || !allIds.contains(flow.get("to"))) {
                    return false;
                }
                if (flow.containsKey("label") && !SimulationV2Validator.text(flow.get("label"), 40)) {
                    return false;
                }
                if (flow.containsKey("tone") && !validTone(flow.get("tone"))) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean validStateMachine(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("states", "transitions"))) {
            return false;
        }
        if (!(params.get("states") instanceof List<?> states) || states.size() < 2 || states.size() > 8) {
            return false;
        }
        Set<String> stateIds = new HashSet<>();
        Set<String> stateAllowed = Set.of("id", "label", "description", "initial", "terminal", "tone");
        for (Object item : states) {
            if (!(item instanceof Map<?, ?> s)
                    || !s.keySet().containsAll(Set.of("id", "label"))
                    || !stateAllowed.containsAll(s.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(s.get("id"), 16) || !SimulationV2Validator.text(s.get("label"), 28)) {
                return false;
            }
            if (!stateIds.add((String) s.get("id"))) {
                return false;
            }
            if (s.containsKey("description") && !SimulationV2Validator.text(s.get("description"), 120)) {
                return false;
            }
            if (s.containsKey("initial") && !(s.get("initial") instanceof Boolean)) {
                return false;
            }
            if (s.containsKey("terminal") && !(s.get("terminal") instanceof Boolean)) {
                return false;
            }
            if (s.containsKey("tone") && !validTone(s.get("tone"))) {
                return false;
            }
        }
        if (!(params.get("transitions") instanceof List<?> transitions)
                || transitions.isEmpty() || transitions.size() > 14) {
            return false;
        }
        Set<String> transAllowed = Set.of("from", "to", "trigger", "detail", "tone");
        for (Object item : transitions) {
            if (!(item instanceof Map<?, ?> t)
                    || !t.keySet().containsAll(Set.of("from", "to", "trigger"))
                    || !transAllowed.containsAll(t.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(t.get("from"), 16)
                    || !SimulationV2Validator.text(t.get("to"), 16)
                    || !SimulationV2Validator.text(t.get("trigger"), 40)) {
                return false;
            }
            if (!stateIds.contains(t.get("from")) || !stateIds.contains(t.get("to"))) {
                return false;
            }
            if (t.containsKey("detail") && !SimulationV2Validator.text(t.get("detail"), 120)) {
                return false;
            }
            if (t.containsKey("tone") && !validTone(t.get("tone"))) {
                return false;
            }
        }
        return true;
    }

    private static boolean validFlow(Map<?, ?> params) {
        if (!params.keySet().contains("steps") || !Set.of("direction", "steps").containsAll(params.keySet())) {
            return false;
        }
        if (params.containsKey("direction")
                && (!(params.get("direction") instanceof String d) || !FLOW_DIRECTIONS.contains(d))) {
            return false;
        }
        if (!(params.get("steps") instanceof List<?> steps) || steps.size() < 2 || steps.size() > 8) {
            return false;
        }
        Set<String> ids = new HashSet<>();
        Set<String> stepAllowed = Set.of("id", "label", "detail", "badge", "tone", "branches");
        Set<String> branchAllowed = Set.of("label", "condition", "detail", "tone");
        for (Object item : steps) {
            if (!(item instanceof Map<?, ?> s)
                    || !s.keySet().containsAll(Set.of("id", "label"))
                    || !stepAllowed.containsAll(s.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(s.get("id"), 16) || !SimulationV2Validator.text(s.get("label"), 36)) {
                return false;
            }
            if (!ids.add((String) s.get("id"))) {
                return false;
            }
            if (s.containsKey("detail") && !SimulationV2Validator.text(s.get("detail"), 100)) {
                return false;
            }
            if (s.containsKey("badge") && !SimulationV2Validator.text(s.get("badge"), 24)) {
                return false;
            }
            if (s.containsKey("tone") && !validTone(s.get("tone"))) {
                return false;
            }
            if (s.containsKey("branches")) {
                if (!(s.get("branches") instanceof List<?> branches) || branches.isEmpty() || branches.size() > 3) {
                    return false;
                }
                for (Object bObj : branches) {
                    if (!(bObj instanceof Map<?, ?> b)
                            || !b.keySet().contains("label")
                            || !branchAllowed.containsAll(b.keySet())) {
                        return false;
                    }
                    if (!SimulationV2Validator.text(b.get("label"), 32)) {
                        return false;
                    }
                    if (b.containsKey("condition") && !SimulationV2Validator.text(b.get("condition"), 32)) {
                        return false;
                    }
                    if (b.containsKey("detail") && !SimulationV2Validator.text(b.get("detail"), 80)) {
                        return false;
                    }
                    if (b.containsKey("tone") && !validTone(b.get("tone"))) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private static boolean validMemoryLayout(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("rows"))) {
            return false;
        }
        if (!(params.get("rows") instanceof List<?> rows) || rows.isEmpty() || rows.size() > 6) {
            return false;
        }
        Set<String> rowAllowed = Set.of("label", "annotation", "cells", "groups");
        Set<String> cellAllowed = Set.of("value", "sublabel", "span", "tone");
        Set<String> groupAllowed = Set.of("label", "start", "span", "tone");
        for (Object rowObj : rows) {
            if (!(rowObj instanceof Map<?, ?> row)
                    || !row.keySet().containsAll(Set.of("label", "cells"))
                    || !rowAllowed.containsAll(row.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(row.get("label"), 32)) {
                return false;
            }
            if (row.containsKey("annotation") && !SimulationV2Validator.text(row.get("annotation"), 48)) {
                return false;
            }
            if (!(row.get("cells") instanceof List<?> cells) || cells.isEmpty() || cells.size() > 16) {
                return false;
            }
            for (Object cellObj : cells) {
                if (!(cellObj instanceof Map<?, ?> cell)
                        || !cell.keySet().contains("value")
                        || !cellAllowed.containsAll(cell.keySet())) {
                    return false;
                }
                if (!SimulationV2Validator.text(cell.get("value"), 16)) {
                    return false;
                }
                if (cell.containsKey("sublabel") && !SimulationV2Validator.text(cell.get("sublabel"), 20)) {
                    return false;
                }
                if (cell.containsKey("span") && !SimulationV2Validator.integer(cell.get("span"), 1, 8)) {
                    return false;
                }
                if (cell.containsKey("tone") && !validTone(cell.get("tone"))) {
                    return false;
                }
            }
            if (row.containsKey("groups")) {
                if (!(row.get("groups") instanceof List<?> groups) || groups.isEmpty() || groups.size() > 8) {
                    return false;
                }
                for (Object gObj : groups) {
                    if (!(gObj instanceof Map<?, ?> g)
                            || !g.keySet().containsAll(Set.of("label", "start", "span"))
                            || !groupAllowed.containsAll(g.keySet())) {
                        return false;
                    }
                    if (!SimulationV2Validator.text(g.get("label"), 24)
                            || !SimulationV2Validator.integer(g.get("start"), 0, 15)
                            || !SimulationV2Validator.integer(g.get("span"), 1, 16)) {
                        return false;
                    }
                    long start = ((Number) g.get("start")).longValue();
                    long span = ((Number) g.get("span")).longValue();
                    if (start + span > cells.size()) {
                        return false;
                    }
                    if (g.containsKey("tone") && !validTone(g.get("tone"))) {
                        return false;
                    }
                }
            }
        }
        return true;
    }

    private static boolean validCompareGrid(Map<?, ?> params) {
        if (!params.keySet().equals(Set.of("columns"))) {
            return false;
        }
        if (!(params.get("columns") instanceof List<?> columns) || columns.size() < 2 || columns.size() > 3) {
            return false;
        }
        Set<String> colAllowed = Set.of("title", "badge", "tone", "summary", "items");
        Set<String> itemAllowed = Set.of("label", "value", "tone");
        for (Object colObj : columns) {
            if (!(colObj instanceof Map<?, ?> col)
                    || !col.keySet().containsAll(Set.of("title", "items"))
                    || !colAllowed.containsAll(col.keySet())) {
                return false;
            }
            if (!SimulationV2Validator.text(col.get("title"), 36)) {
                return false;
            }
            if (col.containsKey("badge") && !SimulationV2Validator.text(col.get("badge"), 24)) {
                return false;
            }
            if (col.containsKey("tone") && !validTone(col.get("tone"))) {
                return false;
            }
            if (col.containsKey("summary") && !SimulationV2Validator.text(col.get("summary"), 120)) {
                return false;
            }
            if (!(col.get("items") instanceof List<?> items) || items.isEmpty() || items.size() > 6) {
                return false;
            }
            for (Object itemObj : items) {
                if (!(itemObj instanceof Map<?, ?> item)
                        || !item.keySet().containsAll(Set.of("label", "value"))
                        || !itemAllowed.containsAll(item.keySet())) {
                    return false;
                }
                if (!SimulationV2Validator.text(item.get("label"), 32)
                        || !SimulationV2Validator.text(item.get("value"), 100)) {
                    return false;
                }
                if (item.containsKey("tone") && !validTone(item.get("tone"))) {
                    return false;
                }
            }
        }
        return true;
    }

    private static boolean validTone(Object value) {
        return value instanceof String s && TONES.contains(s);
    }
}
