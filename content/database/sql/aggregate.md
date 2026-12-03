---
kind: concept
contentKey: database.core.sql.aggregate
topicContentKey: database.core.sql
slug: aggregate
title: "집계 함수가 여러 행을 하나의 결과로 줄이는 방식"
summary: "COUNT·SUM·AVG 같은 집계 함수가 행 집합이나 그룹을 하나의 값으로 줄이고, GROUP BY와 NULL 처리가 결과 행 수를 어떻게 바꾸는지 이해한다."
level: 1
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/functions-aggregate.html"
    title: "PostgreSQL Documentation: Aggregate Functions"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: 집계 함수와 NULL 처리 확인
---
# 집계 함수가 여러 행을 하나의 결과로 줄이는 방식

집계의 핵심은 함수 이름이 아니라 **여러 입력 행이 더 적은 출력 행으로 줄어든다**는 점입니다. 이 행 수 변화 때문에 일반 컬럼과 집계 함수를 함께 SELECT할 때 각 그룹에서 그 컬럼 값이 어떻게 결정되는지 명확해야 합니다.

```sql
SELECT member_id, SUM(amount) AS total_amount
FROM orders
GROUP BY member_id;
```

입력이 주문 1,000건이어도 회원이 80명이면 출력은 최대 80개의 그룹 행이 됩니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "GROUP BY member_id가 여러 주문 행을 그룹 결과로 축소하는 과정",
  "description": "같은 member_id를 가진 여러 주문 행이 하나의 그룹으로 묶이고, SUM(amount) 집계 함수가 각 그룹을 단일 출력 행으로 줄인다.",
  "params": {
    "layers": [
      {
        "id": "input",
        "title": "입력 행 (orders)",
        "subtitle": "3건의 개별 주문 행",
        "tone": "neutral",
        "nodes": [
          { "id": "o101", "label": "order 101", "detail": "member 7, amount 1000", "tone": "primary" },
          { "id": "o102", "label": "order 102", "detail": "member 7, amount 2000", "tone": "primary" },
          { "id": "o103", "label": "order 103", "detail": "member 8, amount 5000", "tone": "success" }
        ]
      },
      {
        "id": "output",
        "title": "GROUP BY member_id 출력",
        "subtitle": "회원별 1개 그룹 행으로 축소",
        "tone": "primary",
        "nodes": [
          { "id": "g7", "label": "member 7 group", "detail": "SUM(amount) = 3000", "badge": "2행 → 1행", "tone": "primary" },
          { "id": "g8", "label": "member 8 group", "detail": "SUM(amount) = 5000", "badge": "1행 → 1행", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "o101", "to": "g7", "label": "member 7 묶음", "tone": "primary" },
      { "from": "o102", "to": "g7", "label": "member 7 묶음", "tone": "primary" },
      { "from": "o103", "to": "g8", "label": "member 8 묶음", "tone": "success" }
    ]
  }
}
```

### `COUNT(*)`와 `COUNT(column)`은 NULL에서 다르다

```sql
SELECT COUNT(*), COUNT(coupon_id)
FROM orders;
```

`COUNT(*)`는 입력 행 수를 세고, `COUNT(coupon_id)`는 NULL이 아닌 표현식의 수를 셉니다. NULL이 가능한 컬럼의 값 존재 개수를 의도한 것인지 전체 행 수를 의도한 것인지 구분해야 합니다.

### 집계 후 원래 행을 그대로 쓸 수 없는 이유

```sql
SELECT member_id, order_id, SUM(amount)
FROM orders
GROUP BY member_id;
```

한 회원 그룹에 `order_id`가 여러 개인데 어떤 `order_id` 하나를 출력해야 하는지 정의되지 않았습니다. 그래서 GROUP BY를 사용한 쿼리에서 SELECT 가능한 값은 그룹 키 또는 그룹 전체에서 하나로 결정되는 집계 결과가 기본입니다. PostgreSQL은 그룹 키에 테이블의 기본 키가 포함되는 등 함수적 종속성을 인정하는 경우 다른 컬럼도 허용합니다. `GROUP BY` 없는 일반 집계는 전체 입력을 하나의 그룹으로 처리합니다. 입력이 비어 있으면 `COUNT(*)`는 0, `SUM`은 NULL을 반환한다는 차이도 API 응답 정책에 반영합니다.

### 원래 행을 유지하고 싶다면 윈도 함수라는 다른 도구가 있다

“회원별 총액도 보고 각 주문 행도 유지”하고 싶다면 집계로 그룹을 줄인 뒤 다시 JOIN할 수도 있지만, 윈도 함수가 더 직접적인 경우가 있습니다. 이 차이는 다음 Concept에서 다룹니다.

집계를 선택할 때 가장 먼저 물어야 할 질문은 **결과에서 원래 행이 남아 있어야 하는가, 그룹 단위 결과만 필요한가**입니다.
