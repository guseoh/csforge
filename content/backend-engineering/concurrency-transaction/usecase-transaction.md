---
kind: concept
contentKey: backend.core.concurrency-transaction.usecase-transaction
topicContentKey: backend.core.concurrency-transaction
slug: usecase-transaction
title: "Use Case와 Transaction 경계"
summary: "사용자 관점에서 함께 성공하거나 실패해야 하는 local DB 변경을 하나의 transaction 경계로 묶고, 외부 HTTP·메일·메시지 같은 side effect는 같은 원자성으로 가정하지 않는다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
- url: https://docs.spring.io/spring-framework/reference/data-access/transaction.html
  title: 'Spring Framework Reference: Transaction Management'
  referenceType: OFFICIAL
  language: en
  displayOrder: 1
  relationNote: Spring의 declarative/programmatic transaction abstraction과 resource synchronization 경계 확인
---
# Use Case와 Transaction 경계

Transaction 경계를 repository method마다 기계적으로 두는 것과 사용자 유스케이스 전체에 두는 것은 결과가 다릅니다. 먼저 **사용자 관점에서 어떤 local DB 변경들이 함께 성공하거나 함께 실패해야 하는가**를 정해야 합니다.

주문 생성에서 다음 세 변경이 같은 PostgreSQL 안에 있다고 해 보겠습니다.

![유스케이스 · 로컬 원자성과 외부 효과](/learning/backend-engineering/local-transaction-effects.svg)

동일 데이터베이스의 세 변경이 실제로 하나의 로컬 트랜잭션에 참여한다는 가정입니다. HTTP 결제나 메일 송신은 이 로컬 원자성의 범위에 포함되지 않습니다.

주문은 생성됐는데 재고 예약이나 쿠폰 사용만 rollback되는 상태가 제품 규칙상 허용되지 않는다면 세 변경을 하나의 DB transaction으로 묶는 것이 자연스럽습니다.

```java
@Transactional
public PlaceOrderResult place(PlaceOrderCommand command) {
    Order order = Order.place(...);
    inventory.reserve(...);
    coupon.use(...);
    orderRepository.save(order);
    return ...;
}
```

여기서 중요한 것은 annotation 위치 자체가 아니라 **이 메서드가 표현하는 유스케이스의 원자 경계**입니다.

### Spring transaction은 실제 transaction manager가 관리하는 자원에 적용된다

Spring의 declarative transaction은 AOP 기반 interceptor와 설정된 transaction manager를 통해 JDBC/JPA 같은 resource의 transaction을 조정합니다. 같은 Java method 안에 코드가 있다는 이유만으로 모든 외부 시스템이 자동으로 같은 transaction에 참여하는 것은 아닙니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "@Transactional 메서드의 실제 트랜잭션 참여 범위",
  "description": "Spring의 선언적 트랜잭션은 설정된 transaction manager가 관리하는 DB 자원에는 적용되지만, 외부 HTTP 호출이나 이메일 발송은 자동으로 롤백하지 못합니다.",
  "params": {
    "layers": [
      {
        "id": "app",
        "title": "애플리케이션 경계",
        "tone": "primary",
        "nodes": [
          {
            "id": "tx_method",
            "label": "@Transactional 메서드",
            "detail": "AOP 프록시가 로컬 DB 트랜잭션 경계를 관리",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "resources",
        "title": "호출 대상 자원",
        "subtitle": "트랜잭션 참여 여부가 자원마다 다름",
        "tone": "neutral",
        "nodes": [
          {
            "id": "pg",
            "label": "PostgreSQL 변경",
            "detail": "로컬 트랜잭션 참여 → 예외 시 자동 rollback",
            "badge": "Rollback 가능",
            "tone": "success"
          },
          {
            "id": "payment",
            "label": "Payment HTTP 호출",
            "detail": "외부 원격 호출 → 자동 rollback 대상 아님",
            "badge": "비참여",
            "tone": "danger"
          },
          {
            "id": "email",
            "label": "Email 발송",
            "detail": "외부 부수 효과 → 자동 rollback 대상 아님",
            "badge": "비참여",
            "tone": "danger"
          }
        ]
      }
    ],
    "flows": [
      { "from": "tx_method", "to": "pg", "label": "local transaction 참여", "tone": "success" },
      { "from": "tx_method", "to": "payment", "label": "자동 rollback 불가", "tone": "danger" },
      { "from": "tx_method", "to": "email", "label": "자동 rollback 불가", "tone": "danger" }
    ]
  }
}
```

Spring 공식 문서도 일반적인 declarative transaction context가 remote call을 자동으로 전파하는 기능으로 설명하지 않습니다. 따라서 `@Transactional`을 distributed transaction 보장처럼 이해하면 안 됩니다.

### 외부 호출을 긴 DB transaction 안에 두면 실패 범위가 더 복잡해진다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "긴 DB 트랜잭션 내부에 외부 호출을 포함한 위험 흐름",
  "description": "DB 트랜잭션이 열린 상태에서 3초짜리 원격 결제 호출을 기다리면 DB 커넥션과 락이 장시간 점유됩니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "begin",
        "label": "DB BEGIN",
        "detail": "DB 커넥션 풀에서 커넥션 획득 및 트랜잭션 시작",
        "tone": "neutral"
      },
      {
        "id": "lock",
        "label": "Row Update / Lock 획득",
        "detail": "대상 레코드에 쓰기 락 유지 시작",
        "tone": "warning"
      },
      {
        "id": "remote",
        "label": "원격 결제 호출 (3초 대기)",
        "detail": "네트워크 응답 대기 중 DB 커넥션과 락을 계속 점유",
        "badge": "병목 구간",
        "tone": "danger"
      },
      {
        "id": "extra_db",
        "label": "추가 DB 변경",
        "detail": "결제 결과를 반영해 추가 테이블 갱신",
        "tone": "neutral"
      },
      {
        "id": "commit",
        "label": "DB COMMIT",
        "detail": "트랜잭션 종료 시점에야 커넥션과 락 반환",
        "tone": "primary"
      }
    ]
  }
}
```

이 구조에서는 remote 응답을 기다리는 동안 DB connection과 lock을 오래 점유할 수 있습니다. 더 큰 문제는 결제사가 성공한 뒤 로컬 DB transaction만 rollback될 수 있다는 점입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "외부 결제 성공 후 로컬 DB 롤백 시 상태 불일치",
  "description": "결제사의 승인은 확정되었는데 이후 로컬 DB 트랜잭션만 롤백되면 두 시스템의 상태가 서로 달라집니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "pay_ok",
        "label": "외부 결제 승인 성공",
        "detail": "결제사 시스템에는 정상 결제로 확정됨",
        "tone": "success"
      },
      {
        "id": "db_rb",
        "label": "로컬 DB Rollback 발생",
        "detail": "후속 DB 오류나 타임아웃으로 로컬 트랜잭션 취소",
        "tone": "danger"
      },
      {
        "id": "split",
        "label": "두 시스템 상태 불일치",
        "detail": "결제는 완료되었으나 주문은 미결제 상태 → 대사·보상 필요",
        "badge": "Split State",
        "tone": "warning"
      }
    ]
  }
}
```

이 경우 하나의 local transaction으로 해결하려 하지 말고 실제 실패 비용에 따라 provider idempotency, outbox, compensation, reconciliation 같은 전략을 검토할 수 있습니다. 어떤 기술을 쓸지는 "외부 효과와 local state가 갈라질 수 있는가"라는 실제 문제부터 확인합니다.

### Transaction이 너무 커도 비용이 생긴다

대량 batch 전체를 하나의 transaction으로 묶으면 rollback 설명은 단순해 보이지만 lock 보유 시간, connection 점유, DB version 보존, 실패 시 재처리 범위가 커집니다. 작업이 독립적인 chunk로 나뉠 수 있다면 더 작은 commit 단위를 선택할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "대량 작업의 전체 트랜잭션 vs Chunk 트랜잭션 비교",
  "description": "10만 건을 하나의 트랜잭션으로 묶는 방식과 1천 건 단위 chunk로 나누어 커밋하는 방식의 실패 범위와 비용 차이입니다.",
  "params": {
    "columns": [
      {
        "title": "10만 건 전체 Transaction",
        "badge": "단일 커밋",
        "tone": "danger",
        "summary": "롤백 설명은 단순하지만 락·커넥션 점유와 실패 시 재처리 비용이 매우 큽니다.",
        "items": [
          { "label": "마지막 1건 실패 시", "value": "10만 건 전체 롤백 및 재처리 가능성", "tone": "danger" },
          { "label": "자원 점유", "value": "락 보유·커넥션·MVCC 버전 보존 비용 급증", "tone": "warning" }
        ]
      },
      {
        "title": "1천 건 Chunk Transaction",
        "badge": "분할 커밋",
        "tone": "success",
        "summary": "커밋 단위를 줄여 자원 점유를 낮추는 대신 실패 chunk 재처리 정책을 함께 설계합니다.",
        "items": [
          { "label": "일부 chunk 실패 시", "value": "이전 chunk는 커밋 유지, 실패 chunk만 재처리", "tone": "success" },
          { "label": "필수 설계 요소", "value": "재시작 지점 기록 및 멱등한 재처리 정책 필요", "tone": "primary" }
        ]
      }
    ]
  }
}
```

작은 transaction이 항상 옳은 것도 아닙니다. chunk 사이의 partial success가 제품 의미상 허용되는지가 먼저입니다.

Use-case transaction을 설계할 때는 repository 개수나 `@Transactional` 관례보다 **어떤 local 상태 변화가 하나의 성공 단위인지, 그리고 그 경계 밖의 side effect 실패를 어떻게 회복할지**를 먼저 정합니다.
