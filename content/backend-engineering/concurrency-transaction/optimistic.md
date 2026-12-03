---
kind: concept
contentKey: backend.core.concurrency-transaction.optimistic
topicContentKey: backend.core.concurrency-transaction
slug: optimistic
title: "Optimistic Version과 충돌 처리"
summary: "읽을 때 본 version을 write 조건에 포함해 stale write를 감지하고, 충돌 감지 이후 재시도·거절·merge 같은 해결 정책은 use case가 별도로 결정한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
- url: https://jakarta.ee/specifications/persistence/3.2/apidocs/jakarta.persistence/jakarta/persistence/version
  title: "Jakarta Persistence 3.2 API: Version"
  referenceType: OFFICIAL
  language: en
  displayOrder: 1
  relationNote: entity version field를 사용해 optimistic lock failure를 감지하는 표준 계약 확인
---
# Optimistic Version과 충돌 처리

Optimistic concurrency control은 다른 요청을 미리 기다리게 하지 않습니다. 대신 **내가 읽은 상태가 write 시점에도 여전히 최신인지 확인하고, 달라졌다면 stale write를 실패시키는 방식**입니다.

주문을 읽었을 때 version이 7이었다고 해 보겠습니다.

```text
Order(id=42, status=PAID, version=7)
```

저장할 때 현재 DB row가 여전히 version 7인지 조건에 포함할 수 있습니다.

```sql
UPDATE orders
SET status = 'CANCELLED',
    version = 8
WHERE id = 42
  AND version = 7;
```

두 사용자가 같은 version을 읽었다면 먼저 성공한 write가 version을 8로 바꾸고, 뒤의 write는 `version = 7` 조건을 만족하지 못합니다.

![낙관적 버전 · 같은 행의 조건부 갱신](/learning/backend-engineering/version-conditional-write.svg)

행이 존재하고 다른 조건은 동일하며 T1이 먼저 커밋한 예입니다. JPA `@Version`은 충돌을 감지하지만 충돌 후 재시도·병합·사용자 안내는 별도 정책입니다.

### JPA의 `@Version`도 같은 문제를 해결한다

Jakarta Persistence의 `@Version`은 엔티티의 revision을 나타내는 field/property를 선언하고, 읽은 뒤 DB의 version이 달라졌다면 optimistic lock failure를 감지하는 표준 계약을 제공합니다.

```java
@Entity
class Order {
    @Id
    private Long id;

    @Version
    private long version;
}
```

직접 조건부 UPDATE를 작성하든 JPA의 version 기능을 사용하든 핵심은 같습니다. **읽은 상태를 아무 조건 없이 마지막 write로 덮어쓰지 않고, 예상했던 revision이 아직 유효한지 검증한다**는 것입니다.

### 충돌 감지와 충돌 해결은 다른 책임이다

Optimistic version은 stale write를 알아내지만 이후 무엇을 해야 하는지는 결정하지 않습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "Version Conflict 감지와 해결 전략 분리",
  "description": "Optimistic version 검사는 stale write를 감지하는 역할까지 담당하며, 이후 대응 정책은 유스케이스 성격에 따라 선택해야 합니다.",
  "params": {
    "layers": [
      {
        "id": "detect",
        "title": "충돌 감지 계층",
        "subtitle": "Stale write 여부만 판별",
        "tone": "warning",
        "nodes": [
          {
            "id": "conflict",
            "label": "Version Conflict 감지",
            "detail": "기대 버전과 현재 저장된 버전 불일치",
            "badge": "Optimistic Lock",
            "tone": "danger"
          }
        ]
      },
      {
        "id": "resolve",
        "title": "충돌 해결 정책 (유스케이스별 선택)",
        "subtitle": "비즈니스 의미에 따라 후속 동작을 결정",
        "tone": "primary",
        "nodes": [
          {
            "id": "reedit",
            "label": "최신 데이터 재조회·재편집",
            "detail": "사용자에게 최신 상태를 보여 주고 다시 수정 유도",
            "tone": "primary"
          },
          {
            "id": "retry",
            "label": "제한적 Retry",
            "detail": "재실행이 안전한 연산일 때 횟수 제한을 두고 재시도",
            "tone": "success"
          },
          {
            "id": "merge",
            "label": "변경 병합 (Merge)",
            "detail": "서로 충돌하지 않는 필드라면 병합 정책 적용",
            "tone": "neutral"
          },
          {
            "id": "reject",
            "label": "409 Conflict 반환",
            "detail": "현재 상태에서는 작업을 계속할 수 없음을 명시적으로 응답",
            "tone": "warning"
          }
        ]
      }
    ],
    "flows": [
      { "from": "conflict", "to": "reedit", "label": "사용자 편집 화면", "tone": "primary" },
      { "from": "conflict", "to": "retry", "label": "안전한 자동 연산", "tone": "success" },
      { "from": "conflict", "to": "merge", "label": "병합 가능 도메인", "tone": "neutral" },
      { "from": "conflict", "to": "reject", "label": "상태 전이 불가", "tone": "warning" }
    ]
  }
}
```

사용자가 입력한 값을 자동으로 다시 적용한다고 business 의미가 항상 보존되는 것은 아닙니다. 예를 들어 재고 구매를 무조건 자동 retry하면 사용자가 보았던 가격·재고 상태와 다른 시점에 구매가 성공할 수 있습니다.

### `0 rows updated`만으로 원인을 과장하지 않는다

직접 조건부 UPDATE를 구현했다면 영향받은 row가 0이라는 것은 **전체 predicate를 만족한 row가 없었다**는 뜻입니다. version이 바뀌었을 수도 있지만 row가 삭제되었거나 다른 조건이 맞지 않았을 수도 있습니다.

애플리케이션이 `404 Not Found`와 `409 Conflict`를 구분해야 한다면 persistence 계약도 그 차이를 설명할 수 있게 설계해야 합니다. 단순 affected-row count를 모든 실패 의미로 과도하게 사용하지 않는 것이 중요합니다.

Optimistic 방식은 충돌이 드물고 기다림보다 명시적인 conflict 처리가 적합한 편집·관리 기능에 잘 맞습니다. 반대로 hot counter처럼 거의 모든 요청이 충돌한다면 atomic SQL이나 다른 상태 모델이 더 단순할 수 있습니다.
