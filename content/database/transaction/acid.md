---
kind: concept
contentKey: database.core.transaction.acid
topicContentKey: database.core.transaction
slug: acid
title: "ACID를 실제 트랜잭션 상태로 이해하기"
summary: "ACID를 네 단어 암기로 끝내지 않고 주문·재고 같은 여러 쓰기가 트랜잭션 안에서 커밋되는 과정과 격리성·내구성이 각각 해결하는 실패 범위를 연결한다."
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.postgresql.org/docs/current/tutorial-transactions.html"
    title: "PostgreSQL Documentation: Transactions"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: BEGIN/COMMIT/ROLLBACK과 all-or-nothing 트랜잭션 개념 확인
  - url: "https://www.postgresql.org/docs/current/runtime-config-wal.html"
    title: "PostgreSQL Documentation: Write Ahead Log"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: synchronous_commit 설정에 따른 커밋 응답과 로컬 WAL flush의 내구성 경계 확인
---
# ACID를 실제 트랜잭션 상태로 이해하기

ACID를 `Atomicity, Consistency, Isolation, Durability` 네 단어로 외워도 실제 장애에서 “이 문제는 트랜잭션으로 해결되는가?”를 판단하기 어렵습니다. 주문 생성과 재고 차감을 한 트랜잭션으로 묶는 상황에서 각 성질이 무엇을 의미하는지 보겠습니다.

```sql
BEGIN;

INSERT INTO orders(id, member_id, status)
VALUES (101, 7, 'CREATED');

UPDATE inventory
SET quantity = quantity - 1
WHERE sku_id = 55
  AND quantity > 0
RETURNING sku_id;
```

애플리케이션은 `UPDATE ... RETURNING` 결과가 한 행인지 확인한 뒤 결정해야 합니다. 한 행이면 `COMMIT`하고, 결과가 없으면 대상 재고가 없거나 조건을 충족하지 못했으므로 `ROLLBACK`합니다. 행의 존재가 별도로 보장된다면 이를 재고 부족으로 해석할 수 있습니다. PostgreSQL은 조건에 맞는 행이 없어 UPDATE 결과가 0행이어도 SQL 오류로 취급하지 않으므로, 확인 없이 커밋하면 주문만 남을 수 있습니다.

### Atomicity: 중간 상태를 최종 결과로 남기지 않는다

주문 INSERT 뒤 재고 차감에서 SQL 오류가 나거나, 조건에 맞는 재고 행이 없어 애플리케이션이 트랜잭션을 취소하면 둘 다 롤백하도록 경계를 만들 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Atomicity: 주문 생성 후 재고 차감 실패 시 전체 롤백 흐름",
  "description": "같은 트랜잭션 안에서 주문 INSERT가 성공했더라도 재고 UPDATE가 오류나 0행 반환으로 실패하면 ROLLBACK으로 두 작업 모두 트랜잭션 전 상태로 되돌린다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "begin",
        "label": "BEGIN (트랜잭션 시작)",
        "detail": "주문 생성과 재고 차감을 하나의 원자적 경계로 묶음",
        "tone": "primary"
      },
      {
        "id": "ins",
        "label": "order INSERT 성공",
        "detail": "주문 행이 트랜잭션 내부에 기록됨",
        "badge": "성공",
        "tone": "success"
      },
      {
        "id": "inv",
        "label": "inventory UPDATE 오류 또는 0행",
        "detail": "조건 미충족(0행)을 애플리케이션이 감지해 롤백 결정",
        "badge": "실패 감지",
        "tone": "danger"
      },
      {
        "id": "rb",
        "label": "ROLLBACK 완료",
        "detail": "주문 INSERT와 재고 모두 트랜잭션 이전 상태로 원복",
        "badge": "All-or-Nothing",
        "tone": "warning"
      }
    ]
  }
}
```

원자성은 외부 결제 API 호출까지 자동으로 되돌려 주는 기능은 아닙니다. DB 롤백이 HTTP로 이미 전송된 결제를 취소하지는 못합니다.

### Consistency: DB가 어떤 유효 상태를 허용할지는 규칙이 필요하다

일관성을 “DB가 업무 규칙을 알아서 지켜 준다”로 오해하면 안 됩니다. PRIMARY KEY, FOREIGN KEY, CHECK 같은 제약 조건과 올바른 트랜잭션 로직이 정의한 불변 조건을 지키며 유효한 상태에서 유효한 상태로 이동하도록 설계해야 합니다.

### Isolation: 동시에 실행되는 트랜잭션이 서로 간섭하는 방식을 제한한다

두 트랜잭션이 같은 재고를 동시에 읽고 수정하면 lost update나 serialization conflict가 생길 수 있습니다. 어떤 현상을 허용하고 막을지는 격리 수준과 잠금·원자적 UPDATE 선택으로 구체화됩니다.

### Durability: 커밋 성공과 실제 보존 경계를 설정과 함께 본다

내구성은 커밋된 변경을 장애 뒤에도 복구할 수 있어야 한다는 성질입니다. PostgreSQL의 일반적인 내구성 설정에서는 WAL을 이용해 이 계약을 구현하고, `synchronous_commit`이 `off`가 아닌 로컬 동기화 모드에서는 커밋 성공을 반환하기 전에 로컬 WAL flush를 기다립니다.

하지만 PostgreSQL은 성능을 위해 내구성을 완화하는 설정도 제공합니다. 예를 들어 `synchronous_commit=off`에서는 성공이 클라이언트에 먼저 보고되고 WAL이 나중에 flush될 수 있어, 장애 시 최근에 성공으로 응답한 트랜잭션 일부가 유실될 수 있습니다. 따라서 **“COMMIT 성공”이라는 SQL 동작과 “어느 실패까지 성공 응답을 보존하는가”라는 내구성 계약을 DB 설정과 분리해 확인해야 합니다.** 리플리카까지 즉시 반영되었는지, 외부 시스템도 같은 상태인지 역시 내구성 한 단어가 보장하는 것은 아닙니다.

ACID는 “트랜잭션을 쓰면 안전하다”라는 주문이 아니라 **DB 트랜잭션 경계가 해결하는 실패와 동시성 범위를 정확히 나누는 언어**입니다.
