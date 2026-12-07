"""Compare full daily audit reports; keep original budgets visible and forbid new regression."""
import json
from pathlib import Path
import sys

LIMITS = {
    "Concept detail": 7, "Quiz resume": 5, "Quiz result": 6,
    "Wrong note list": 5, "Wrong note list 50": 5,
    "Review list": 3, "Review list 50": 3,
}

def read(path):
    rows = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if not line.startswith("| history"):
            continue
        dataset, route, sql, duplicates, entities, body, elapsed = [
            value.strip() for value in line.strip("|").split("|")
        ]
        key = (dataset, route)
        assert dataset in ("history20", "history100") and key not in rows
        rows[key] = dict(sql=int(sql), duplicate_shapes=int(duplicates),
                         entities=int(entities), body_bytes=int(body), p50_ms=int(elapsed))
    expected = {(dataset, route) for dataset in ("history20", "history100")
                for route in ["Dashboard","Learning areas","Learning area detail","Concept list","Concept detail","Search","Quiz generation","Quiz resume","Quiz result","Wrong note list","Wrong note detail","Review list"]}
    expected |= {("history100", "Wrong note list 50"), ("history100", "Review list 50")}
    assert rows.keys() == expected, "missing or unexpected daily audit route"
    return rows

baseline, final = map(read, sys.argv[1:])
assert baseline.keys() == final.keys(), "incomplete or unmatched daily routes"
results, failures = [], []
for key in sorted(baseline):
    before, after = baseline[key], final[key]
    limit = LIMITS.get(key[1])
    before_violation = limit is not None and (before["sql"] > limit or before["duplicate_shapes"] > 0)
    after_violation = limit is not None and (after["sql"] > limit or after["duplicate_shapes"] > 0)
    # Compare all routes (including ones without an original hard budget).
    regressed = (after["sql"] > before["sql"] or after["duplicate_shapes"] > before["duplicate_shapes"]
                 or (after_violation and not before_violation))
    row = dict(dataset=key[0], route=key[1], baseline=before, final=after,
               budget=limit, baseline_violation=before_violation, final_violation=after_violation,
               regression=regressed)
    results.append(row)
    if regressed:
        failures.append(row)
print(json.dumps(results, ensure_ascii=False, indent=2))
if failures:
    raise SystemExit("New daily SQL/duplicate-shape regression; investigate before merge")
