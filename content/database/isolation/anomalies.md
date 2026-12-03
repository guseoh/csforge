---
kind: concept
contentKey: database.core.isolation.anomalies
topicContentKey: database.core.isolation
slug: anomalies
title: "동시 트랜잭션에서 생기는 읽기 이상 현상"
summary: "dirty read·non-repeatable read·phantom read를 정의 암기가 아니라 두 트랜잭션의 실행 순서로 구분하고, 격리 수준이 어떤 관측을 허용하는지 판단한다."
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.postgresql.org/docs/current/transaction-iso.html"
    title: "PostgreSQL Documentation: Transaction Isolation"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: SQL 격리 이상 현상과 PostgreSQL 각 격리 수준의 실제 보장 확인
---
# 동시 트랜잭션에서 생기는 읽기 이상 현상

격리 수준을 표로 외우기 전에 두 트랜잭션이 어떤 순서로 읽고 쓰는지 직접 따라가야 합니다. 같은 SQL도 **다른 트랜잭션의 커밋 시점과 내가 사용하는 스냅샷**에 따라 보이는 값이 달라질 수 있습니다. SQL 표준에서 격리 수준을 설명할 때 사용하는 대표 현상과, 애플리케이션에서 자주 만나는 lost update·read/write skew를 구분해 보겠습니다.

### Dirty read: 커밋되지 않은 값을 읽는 경우

![읽기 이상 현상: 트랜잭션 사이의 변화](/learning/database/isolation-anomalies.svg)

*SQL의 대표적인 읽기 이상 현상을 비교합니다. PostgreSQL READ COMMITTED는 dirty read를 허용하지 않습니다.*

T2가 T1의 커밋되지 않은 값을 읽었다면 dirty read입니다. T1이 롤백하면 T2는 결국 존재하지 않았던 상태를 기반으로 판단한 셈입니다. PostgreSQL에서는 `READ UNCOMMITTED`를 요청해도 실질적으로 READ COMMITTED처럼 동작하므로 dirty read를 허용하지 않습니다.

### Non-repeatable read: 같은 행을 다시 읽었는데 값이 달라진다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "Non-repeatable read 발생 순서",
  "description": "READ COMMITTED에서 T1이 같은 행을 두 번 SELECT하는 사이에 T2가 값을 수정하고 커밋하면, 두 번째 SELECT에서 다른 값을 읽게 된다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1", "role": "읽기 트랜잭션", "tone": "primary" },
      { "id": "db", "label": "DB (balance)", "role": "행 데이터", "tone": "neutral" },
      { "id": "t2", "label": "T2", "role": "쓰기 트랜잭션", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "db", "label": "BEGIN / SELECT balance", "detail": "첫 번째 문장 스냅샷으로 조회", "kind": "request", "tone": "primary" },
      { "from": "db", "to": "t1", "label": "100 반환", "kind": "response", "tone": "primary" },
      { "from": "t2", "to": "db", "label": "BEGIN / UPDATE balance=200", "detail": "같은 행의 balance를 200으로 변경", "kind": "request", "tone": "warning" },
      { "from": "t2", "to": "db", "label": "COMMIT", "detail": "변경된 행 버전이 커밋됨", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "SELECT balance (재조회)", "detail": "새 문장 스냅샷을 얻어 조회", "kind": "request", "tone": "danger" },
      { "from": "db", "to": "t1", "label": "200 반환 (값 변경 관측)", "detail": "같은 트랜잭션 안에서 100 → 200으로 달라짐", "kind": "response", "tone": "danger" },
      { "from": "t1", "to": "db", "label": "COMMIT", "kind": "request", "tone": "neutral" }
    ]
  }
}
```

READ COMMITTED에서는 T1의 두 SELECT가 서로 다른 SQL 문 스냅샷을 사용할 수 있어 이런 변화가 보일 수 있습니다.

### Phantom read: 같은 조건의 행 집합이 달라진다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "Phantom read 발생 순서",
  "description": "T1이 조건을 만족하는 행 집합을 두 번 조회하는 사이에 T2가 새 행을 삽입하고 커밋하면, 두 번째 조회에서 이전에는 없던 행이 포함된다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1", "role": "집계 트랜잭션", "tone": "primary" },
      { "id": "db", "label": "DB (orders)", "role": "PENDING 행 집합", "tone": "neutral" },
      { "id": "t2", "label": "T2", "role": "삽입 트랜잭션", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "db", "label": "BEGIN / SELECT count(*) WHERE PENDING", "detail": "조건에 맞는 행 수를 첫 스냅샷으로 조회", "kind": "request", "tone": "primary" },
      { "from": "db", "to": "t1", "label": "10건 반환", "kind": "response", "tone": "primary" },
      { "from": "t2", "to": "db", "label": "BEGIN / INSERT PENDING row", "detail": "조건을 만족하는 새 행 추가", "kind": "request", "tone": "warning" },
      { "from": "t2", "to": "db", "label": "COMMIT", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "SELECT count(*) WHERE PENDING", "detail": "같은 조건으로 재조회", "kind": "request", "tone": "danger" },
      { "from": "db", "to": "t1", "label": "11건 반환 (행 집합 변화)", "detail": "새 행이 끼어들어 유령 행(phantom) 관측", "kind": "response", "tone": "danger" },
      { "from": "t1", "to": "db", "label": "COMMIT", "kind": "request", "tone": "neutral" }
    ]
  }
}
```

같은 특정 행의 값이 바뀐 것이 아니라 **조건을 만족하는 행 집합 자체가 달라진 것**이 핵심입니다.

### Lost update: 먼저 읽은 값을 기준으로 한 쓰기가 다른 변경을 덮어버린다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "Lost update 발생 순서",
  "description": "두 트랜잭션이 같은 초기값 10을 읽고 애플리케이션에서 각각 9를 계산해 절대값으로 UPDATE하면, 먼저 커밋된 변경이 뒤따른 UPDATE에 덮어씌워진다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1", "role": "트랜잭션 1", "tone": "primary" },
      { "id": "db", "label": "DB (quantity)", "role": "재고 행", "tone": "neutral" },
      { "id": "t2", "label": "T2", "role": "트랜잭션 2", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "db", "label": "BEGIN / SELECT quantity", "detail": "초기값 10 조회", "kind": "request", "tone": "primary" },
      { "from": "t2", "to": "db", "label": "BEGIN / SELECT quantity", "detail": "같은 초기값 10 조회", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "t1", "label": "애플리케이션에서 10 - 1 = 9 계산", "kind": "self", "tone": "primary" },
      { "from": "t2", "to": "t2", "label": "애플리케이션에서 10 - 1 = 9 계산", "kind": "self", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "UPDATE quantity = 9", "detail": "행 잠금 획득 후 9 기록", "kind": "request", "tone": "primary" },
      { "from": "t2", "to": "db", "label": "UPDATE quantity = 9 (대기)", "detail": "T1 행 잠금 해제를 기다림", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "COMMIT", "detail": "T1 변경 확정 및 잠금 해제", "kind": "request", "tone": "success" },
      { "from": "t2", "to": "db", "label": "대기 종료 후 UPDATE quantity = 9", "detail": "T1의 감소를 덮어쓰고 9로 커밋(갱신 손실)", "kind": "request", "tone": "danger" }
    ]
  }
}
```

두 요청 모두 감소시켰다고 생각하지만 최종 값은 9라서 한 번의 변경이 사라졌습니다. 이것은 `SELECT → 애플리케이션 계산 → 절대값 UPDATE` 같은 읽기-수정-쓰기에서 특히 주의해야 합니다. 반대로 `UPDATE ... SET quantity = quantity - 1`처럼 DB가 현재 행 버전을 기준으로 직접 계산하는 SQL 문은 PostgreSQL의 동시 UPDATE 처리 방식이 다르므로 같은 예와 동일시하면 안 됩니다.

### Read skew와 write skew: 여러 행의 관계가 불변 조건을 깨뜨릴 수 있다

Read skew는 한 트랜잭션이 서로 관련된 여러 값을 읽는 동안 동시 커밋 때문에 **서로 다른 시점의 상태를 조합해 관측**하는 문제를 가리킬 때 사용합니다. 예를 들어 READ COMMITTED에서 account A를 읽은 뒤 다른 트랜잭션이 A→B 송금을 커밋하고, 이어서 B를 읽으면 한 시점에 존재하지 않았던 조합을 계산할 수 있습니다.

Write skew는 두 트랜잭션이 같은 조건을 읽고 **서로 다른 행을 변경**해 각자 단독으로는 타당해 보이지만 함께 커밋했을 때 불변 조건을 깨는 형태입니다. 당직 의사 두 명이 각각 “현재 2명이 있으니 나는 빠져도 된다”고 읽고 자기 행만 off-duty로 바꾸는 사례가 대표적입니다. 같은 행을 덮어쓰는 lost update와 구분해야 합니다.

이런 이름들은 문제를 식별하는 언어일 뿐, 모든 DBMS가 같은 내부 메커니즘으로 막는다는 뜻은 아닙니다. PostgreSQL의 격리 수준, 명시적 잠금, UNIQUE/CHECK 제약 조건, 조건부 UPDATE 같은 실제 보호 수단을 불변 조건의 모양에 맞게 선택해야 합니다.

격리 수준은 “높을수록 무조건 좋다”가 아니라 **현재 유스케이스에서 허용하면 안 되는 동시 관측과 쓰기 패턴이 무엇인지**를 정하고 그 비용을 지불하는 선택입니다.
