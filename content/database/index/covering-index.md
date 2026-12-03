---
kind: concept
contentKey: database.core.index.covering-index
topicContentKey: database.core.index
slug: covering-index
title: "커버링 인덱스와 Index-only scan"
summary: "검색 키가 아닌 반환 컬럼을 INCLUDE로 인덱스에 포함해 힙 접근을 줄일 수 있는 원리와 PostgreSQL의 visibility map 조건 때문에 항상 Index-only scan이 되는 것은 아님을 이해한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/indexes-index-only-scans.html"
    title: "PostgreSQL Documentation: Index-Only Scans and Covering Indexes"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: INCLUDE, 힙 가시성 확인과 Index-only scan 조건 확인
---
# 커버링 인덱스와 Index-only scan

일반 Index Scan은 인덱스에서 행 후보를 찾은 뒤 필요한 컬럼을 읽기 위해 테이블의 힙 페이지를 방문할 수 있습니다. 목록 쿼리가 아주 자주 실행되고 반환 컬럼이 적다면 **쿼리에 필요한 데이터를 인덱스 안에서 충족**해 힙 접근을 줄이는 방법을 검토할 수 있습니다.

```sql
CREATE INDEX idx_orders_member_created
ON orders(member_id, created_at DESC)
INCLUDE (status, total_amount);
```

```sql
SELECT created_at, status, total_amount
FROM orders
WHERE member_id = 42
ORDER BY created_at DESC
LIMIT 20;
```

### 키 컬럼과 포함 컬럼의 역할이 다르다

`member_id`, `created_at`은 탐색·정렬에 사용하는 인덱스 키입니다. `status`, `total_amount`는 검색 순서를 만들 필요 없이 반환 데이터로 저장할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "커버링 인덱스 엔트리 내부 구조 (KEY vs INCLUDE)",
  "description": "탐색·정렬에 참여하는 키 컬럼과 리프 페이지에 반환용으로만 동봉되는 INCLUDE 페이로드의 역할을 구분한다.",
  "params": {
    "layers": [
      {
        "id": "key-layer",
        "title": "Search / Order Key 컬럼",
        "subtitle": "B-tree 내부·리프 노드의 탐색 및 정렬 기준",
        "tone": "primary",
        "nodes": [
          { "id": "member-id", "label": "member_id", "badge": "WHERE =", "detail": "동등 조건 탐색의 선두 키", "tone": "primary" },
          { "id": "created-at", "label": "created_at DESC", "badge": "ORDER BY", "detail": "정렬된 순서로 스캔해 별도 Sort 생략", "tone": "primary" }
        ]
      },
      {
        "id": "include-layer",
        "title": "INCLUDE Payload 컬럼",
        "subtitle": "리프 엔트리에만 저장되어 SELECT 반환에 사용 (정렬·유일성 미참여)",
        "tone": "success",
        "nodes": [
          { "id": "status", "label": "status", "badge": "반환 전용", "detail": "힙 페이지 방문 없이 인덱스에서 즉시 반환", "tone": "success" },
          { "id": "total-amount", "label": "total_amount", "badge": "반환 전용", "detail": "키 크기를 불필요하게 키우지 않으면서 프로젝션 충족", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "key-layer", "to": "include-layer", "label": "리프 도달 후 힙 없이 반환 (all-visible 시)", "tone": "success" }
    ]
  }
}
```

![PostgreSQL Index-only scan: 인덱스 값과 가시성 확인](/learning/database/index-covering.svg)

*PostgreSQL 16 B-tree 예시입니다. 필요한 컬럼이 인덱스에 있어도 힙 페이지의 all-visible 비트에 따라 힙 접근 여부가 달라집니다.*

### 모든 쿼리가 바로 Index-only scan이 되는 것은 아니다

PostgreSQL의 MVCC 때문에 현재 트랜잭션에서 행이 보이는지 확인해야 합니다. 힙 페이지의 가시성 정보를 visibility map에서 확인할 수 있을 때 힙 접근을 피할 수 있습니다. 자주 수정되는 테이블은 all-visible 페이지 비율이 낮아 기대한 이득이 줄 수 있습니다. 그림처럼 페이지 7의 비트가 설정돼 있다면 인덱스 값만 반환할 수 있지만, 페이지 8의 비트가 설정돼 있지 않으면 실제 튜플의 가시성을 확인해야 합니다. 실행 계획에 `Index Only Scan`이 표시돼도 `Heap Fetches`가 0이라는 보장은 아닙니다. `INCLUDE` 컬럼은 탐색 키가 아니며 UNIQUE 인덱스의 유일성 검사 대상에도 포함되지 않습니다.

### 커버링 인덱스는 인덱스 크기를 키운다

포함 컬럼이 많거나 큰 값을 포함하면 인덱스가 커지고 쓰기 비용도 증가합니다. `SELECT *`를 인덱스 하나로 모두 덮겠다는 식으로 만들면 저장 공간과 캐시 측면에서 오히려 손해가 될 수 있습니다.

따라서 커버링 인덱스는 **매우 자주 읽는 좁은 프로젝션에서 힙 접근 비용이 실제 병목인지 측정한 뒤** 쓰는 최적화입니다. `EXPLAIN (ANALYZE, BUFFERS)`에서 heap fetch와 버퍼 접근을 비교하면 판단 근거를 만들 수 있습니다.
