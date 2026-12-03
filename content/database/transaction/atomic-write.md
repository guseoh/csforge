---
kind: concept
contentKey: database.core.transaction.atomic-write
topicContentKey: database.core.transaction
slug: atomic-write
title: "읽기-수정-쓰기보다 원자적 SQL이 강한 경우"
summary: "값을 읽어 애플리케이션에서 계산한 뒤 쓰는 구간에 생기는 동시성 틈을 이해하고 조건부 UPDATE·증감 SQL처럼 한 문장 안에서 검증과 변경을 원자적으로 처리하는 패턴을 판단한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/sql-update.html"
    title: "PostgreSQL Documentation: UPDATE"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: UPDATE 표현식과 WHERE 조건을 이용한 원자적 변경 확인
  - url: "https://www.postgresql.org/docs/current/transaction-iso.html"
    title: "PostgreSQL Documentation: Transaction Isolation"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: READ COMMITTED에서 동시 UPDATE 대기 후 최신 행 버전에 WHERE 조건을 다시 평가하는 동작 확인
---
# 읽기-수정-쓰기보다 원자적 SQL이 강한 경우

재고가 1개 남았는데 두 요청이 동시에 주문한다고 가정합니다. 먼저 재고를 읽고 애플리케이션에서 감소량을 계산한 다음 절대값을 저장하면 두 요청 모두 1을 읽고 0을 저장할 수 있습니다. 최종 재고는 0이지만 두 주문을 모두 성공 처리하면 재고 불변 조건을 위반합니다.

![조건부 UPDATE: 두 요청의 재고 경합](/learning/database/transaction-atomic-update.svg)

*PostgreSQL 16 READ COMMITTED 예시입니다. 기다리던 UPDATE는 먼저 커밋된 최신 행에 조건을 재평가할 수 있습니다.*

그림은 이 경쟁을 조건부 UPDATE로 처리하는 경우입니다. A가 먼저 갱신하고 커밋하면 B는 갱신된 행의 조건을 다시 평가합니다. 반대로 A가 롤백하면 B가 성공할 수 있으므로 승자와 결과는 실행 조건에 따라 달라집니다. 하나의 트랜잭션 안에서 실행한다는 사실만으로, 격리 수준과 잠금 동작을 고려하지 않은 읽기-수정-쓰기(read-modify-write) 경쟁이 원하는 방식으로 직렬화된다고 가정하면 안 됩니다.

### 조건과 변경을 한 SQL에 넣을 수 있다

```sql
UPDATE inventory
SET quantity = quantity - 1
WHERE sku_id = :skuId
  AND quantity > 0;
```

PostgreSQL의 `READ COMMITTED`에서 동시에 실행된 `UPDATE`가 같은 행을 만나면 뒤의 UPDATE는 먼저 실행 중인 트랜잭션의 종료를 기다릴 수 있습니다. 앞 트랜잭션이 커밋해 행 버전이 바뀌었다면 PostgreSQL은 그 **갱신된 행 버전에 `WHERE` 조건을 다시 평가**하고, 여전히 조건을 만족할 때만 UPDATE를 적용합니다. 그래서 단순한 카운터·한도·재고처럼 “현재 DB 값이 조건을 만족할 때 한 번 변경한다”는 작은 상태 전이는 애플리케이션의 읽기-수정-쓰기보다 경쟁 구간을 줄일 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "조건부 UPDATE의 행 잠금과 최신 버전 WHERE 재평가",
  "description": "재고가 1인 행에 두 요청이 동시에 조건부 UPDATE를 보내면, 요청 A가 커밋한 뒤 대기하던 요청 B가 최신 행(quantity=0)에 조건을 재평가해 false로 안전하게 차단된다.",
  "params": {
    "participants": [
      { "id": "reqa", "label": "요청 A", "role": "선행 UPDATE", "tone": "primary" },
      { "id": "db", "label": "DB (inventory)", "role": "초기 quantity = 1", "tone": "neutral" },
      { "id": "reqb", "label": "요청 B", "role": "후행 UPDATE", "tone": "warning" }
    ],
    "steps": [
      { "from": "reqa", "to": "db", "label": "조건부 UPDATE (quantity 양수일 때 -1)", "detail": "행 잠금을 먼저 획득해 quantity를 1 → 0으로 갱신", "kind": "request", "tone": "primary" },
      { "from": "reqb", "to": "db", "label": "동일 행 조건부 UPDATE (대기)", "detail": "요청 A의 트랜잭션 종료까지 행 잠금 대기", "kind": "request", "tone": "warning" },
      { "from": "reqa", "to": "db", "label": "COMMIT (quantity = 0 확정)", "kind": "request", "tone": "success" },
      { "from": "db", "to": "reqb", "label": "최신 행에 조건 재평가 → false (0행 갱신)", "detail": "quantity=0이므로 조건 불충족, 최종 재고 0 유지", "kind": "response", "tone": "danger" }
    ]
  }
}
```

### 영향받은 행 수의 의미를 과장하지 않는다

갱신된 행 수가 1이면 이 SQL 문이 조건을 만족한 행을 실제로 변경했다는 강한 신호가 됩니다. 하지만 0은 항상 “재고가 0이다”만 뜻하지 않습니다. `sku_id` 자체가 존재하지 않거나 다른 조건을 만족하지 못해도 0일 수 있습니다. 따라서 애플리케이션 계약이 `0 = OUT_OF_STOCK`으로 해석하려면 대상 행의 존재가 별도로 보장되거나, “행 없음과 조건 불충족을 같은 실패 결과로 취급한다”는 정책이 명시되어야 합니다.

```java
int updated = inventoryRepository.decreaseIfAvailable(skuId);
if (updated == 0) {
    throw new OutOfStockException(); // 행 존재가 별도 불변 조건으로 보장될 때
}
```

### 모든 업무 규칙을 SQL 한 줄에 넣으라는 뜻은 아니다

주문 상태, 쿠폰, 결제 정책처럼 여러 애그리거트와 복잡한 도메인 판단이 필요한 규칙을 거대한 UPDATE CASE 문으로 밀어 넣으면 가독성과 테스트 가능성이 크게 나빠질 수 있습니다. **DB가 직접 비교·증감하기 좋은 작은 불변 조건**인지 구분해야 합니다.

원자적 SQL은 잠금이나 낙관적 버전 검사를 모두 대체하는 만능 기법이 아닙니다. 하지만 카운터, 한도, 재고처럼 **현재 DB 값에 조건을 걸고 작은 상태 전이를 수행할 수 있는 문제**에서는 매우 강력한 선택입니다.
