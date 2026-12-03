---
kind: concept
contentKey: database.core.query-patterns.offset-pagination
topicContentKey: database.core.query-patterns
slug: offset-pagination
title: "Offset 페이지네이션의 비용과 안정성"
summary: "LIMIT/OFFSET이 페이지 번호 UI에는 편리하지만 큰 OFFSET에서 앞 행을 건너뛰는 비용과 동시 INSERT/DELETE에 따른 페이지 밀림(page drift)이 생기는 이유를 이해한다."
level: 3
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.postgresql.org/docs/current/queries-limit.html"
    title: "PostgreSQL Documentation: LIMIT and OFFSET"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: LIMIT/OFFSET과 결정적인 ORDER BY의 필요성 확인
---
# Offset 페이지네이션의 비용과 안정성

페이지 번호 UI에서는 `LIMIT 20 OFFSET 1980`처럼 원하는 페이지로 바로 이동하는 방식이 자연스럽습니다. 하지만 OFFSET은 “DB가 앞 1,980행을 아예 존재하지 않는 것처럼 건너뛴다”는 마법이 아닙니다. 실행 계획에 따라 **앞 행을 찾아낸 뒤 버려야 하는 작업**이 필요할 수 있습니다.

```sql
SELECT id, created_at
FROM orders
ORDER BY created_at DESC, id DESC
LIMIT 20 OFFSET 200000;
```

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "큰 OFFSET(200000)에서 앞 행을 건너뛰는 비용 구조",
  "description": "LIMIT 20 OFFSET 200000은 정렬된 결과의 앞 200,000행을 찾아내고 버린 뒤에야 마지막 20행을 반환하므로, 페이지가 깊어질수록 조회 비용이 커진다.",
  "params": {
    "rows": [
      {
        "label": "정렬된 결과",
        "annotation": "LIMIT 20 OFFSET 200000",
        "cells": [
          { "value": "1 ... 200000", "sublabel": "읽고·찾고 버림", "span": 6, "tone": "warning" },
          { "value": "200001..200020", "sublabel": "실제 반환 (20행)", "span": 2, "tone": "success" }
        ]
      }
    ]
  }
}
```

데이터가 커질수록 큰 OFFSET의 조회 비용이 증가할 수 있습니다.

### ORDER BY가 없으면 페이지 자체가 안정적이지 않다

PostgreSQL은 LIMIT/OFFSET을 사용할 때 결과 순서를 명시하지 않으면 어떤 행 집합이 나올지 예측 가능한 계약이 아닙니다.

```sql
ORDER BY created_at DESC, id DESC
```

`created_at`이 같은 행이 있을 수 있다면 `id` 같은 동률 해소 기준을 추가해 전체 순서를 결정하는 것이 좋습니다.

### 동시 변경이 페이지 밀림을 만든다

사용자가 1페이지를 본 뒤 그 앞에 새 행이 10개 INSERT되면 2페이지의 OFFSET 기준이 밀립니다. 앞쪽에 삽입된 행 때문에 이미 본 행이 다시 나올 수 있습니다. 반대로 앞쪽 행이 삭제되거나 정렬 키가 변경되면 일부 기존 행을 건너뛸 수 있습니다. 고유한 ORDER BY가 있어도 서로 다른 요청의 스냅샷을 고정하지는 않습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "동시 INSERT에 따른 Offset 페이지 밀림(Page Drift)",
  "description": "1페이지 조회 후 앞쪽에 새 행이 삽입되면 다음 요청의 OFFSET 20 기준 위치 자체가 밀려 이미 본 행이 중복 노출될 수 있다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "p1",
        "label": "page 1 조회 완료",
        "detail": "1~20번째 행을 사용자에게 표시",
        "tone": "primary"
      },
      {
        "id": "ins",
        "label": "앞쪽에 새 행 10개 INSERT",
        "detail": "최신순 정렬의 선두 위치에 신규 데이터 10건 추가",
        "badge": "동시 변경",
        "tone": "warning"
      },
      {
        "id": "drift",
        "label": "OFFSET 20 기준 위치 이동",
        "detail": "기존 11~20번째 행이 2페이지로 밀려 중복 노출 발생",
        "badge": "Page Drift",
        "tone": "danger"
      }
    ]
  }
}
```

### 그래도 Offset이 좋은 경우가 있다

데이터 규모가 적당하고 깊은 페이지 이동이 드물며 UI가 정확한 페이지 번호, 전체 개수, 임의 페이지 이동을 요구한다면 Offset 방식이 단순하고 충분할 수 있습니다. 최적화 기술을 쓰기 전에 실제 데이터 크기와 사용자 경험을 봅니다.

Offset 페이지네이션은 나쁜 방식이 아니라 **페이지 번호의 편의와 큰 OFFSET 조회·페이지 밀림 비용을 교환하는 방식**입니다.
