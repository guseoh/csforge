"""Validate and summarize Phase 6 JSONL without dropping failed or missing samples."""
import collections
import json
import math
import pathlib
import statistics
import sys

BASE = "c6d108cff8224c531d5d82e148ef35d9055075e0"
SHALLOW = "94aa65f5246882e6c6eef91256e06330f6a2b962"
FINAL = "2998f6ab742f29ca0f263ae07abbdd07d698b49f"

def summarize(values):
    assert values and all(isinstance(v, (int, float)) and math.isfinite(v) for v in values)
    ordered = sorted(values)
    return {"n": len(values), "min": ordered[0], "median": statistics.median(ordered),
            "p95_nearest_rank": ordered[math.ceil(.95 * len(ordered)) - 1], "max": ordered[-1]}

def load(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]

kind, directory = sys.argv[1:]
root = pathlib.Path(directory)
groups = collections.defaultdict(list)
if kind == "browser":
    for block, sha in enumerate([BASE, FINAL, FINAL, BASE], 1):
        rows = load(root / f"block-{block}.jsonl")
        assert len(rows) == 20
        seen = set()
        for row in rows:
            assert row["commit"] == sha and row["block"] == str(block)
            key = (row["authDelay"], row["authenticated"], row["iteration"])
            assert key not in seen and key[0] in (30, 850) and key[1] in (True, False) and 1 <= key[2] <= 5
            seen.add(key)
            row["authCalls"] = sum(call == "auth/session" for call in row["calls"])
            row["apiCalls"] = len(row["calls"])
            groups[(sha, key[0], key[1])].append(row)
    assert len(groups) == 8
    fields = ["shell", "contentHeading", "ttfb", "fcp", "lcp", "cls", "htmlBytes", "jsBytes", "authCalls", "apiCalls"]
    size = 10
elif kind == "origin":
    for label, sha in [("baseline", BASE), ("shallow", SHALLOW), ("final", FINAL)]:
        rows = load(root / f"{label}.jsonl")
        assert len(rows) == 121
        seen = set()
        for row in rows:
            assert row["sourceSha"] == sha
            key = (row["route"], row["request"], row["iteration"])
            assert key not in seen
            seen.add(key)
            if row["request"] == "after-unrelated-change":
                groups[(sha, row["route"], row["request"])].append(row)
                assert row["status"] == (304 if sha == SHALLOW else 200)
                continue
            assert row["request"] in ("full", "conditional") and 1 <= row["iteration"] <= 20
            assert row["status"] == (304 if sha != BASE and row["request"] == "conditional" else 200)
            if row["status"] == 304:
                assert row["bodyBytes"] == 0
            groups[(sha, row["route"], row["request"])].append(row)
    assert len(groups) == 21
    fields = ["status", "hibernateSql", "bodyBytes", "elapsedMs", "jsonWrites", "jsonWriteMs"]
    size = 20
else:
    raise ValueError(kind)

output = []
for key, rows in sorted(groups.items()):
    assert len(rows) == (1 if kind == "origin" and key[-1] == "after-unrelated-change" else size)
    output.append({"group": key, "metrics": {field: summarize([row[field] for row in rows]) for field in fields}})
print(json.dumps(output, ensure_ascii=False, indent=2))
