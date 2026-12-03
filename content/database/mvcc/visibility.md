---
kind: concept
contentKey: database.core.mvcc.visibility
topicContentKey: database.core.mvcc
slug: visibility
title: "스냅샷 가시성을 시간 흐름으로 추론하기"
summary: "스냅샷이 단순한 테이블 복사본이 아니라 어떤 트랜잭션의 변경이 현재 SQL 문에 보이는지 판단하는 기준이라는 점을 이해하고 READ COMMITTED와 REPEATABLE READ의 스냅샷 유지 범위 차이를 추론한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.postgresql.org/docs/current/mvcc.html"
    title: "PostgreSQL Documentation: Concurrency Control"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: MVCC 스냅샷과 격리 수준 전반 확인
  - url: "https://www.postgresql.org/docs/current/sql-set-transaction.html"
    title: "PostgreSQL Documentation: SET TRANSACTION"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: READ COMMITTED와 REPEATABLE READ의 스냅샷 기준 시점 확인
---
# 스냅샷 가시성을 시간 흐름으로 추론하기

스냅샷을 “그 순간 테이블을 통째로 복사한 것”이라고 이해할 필요는 없습니다. PostgreSQL에서 스냅샷은 현재 쿼리가 **어떤 트랜잭션의 결과를 보이는 것으로 판단할지** 정하는 기준입니다. 실제 행 버전은 테이블에 공존하고 가시성 규칙이 읽을 버전을 선택합니다.

### READ COMMITTED에서는 SQL 문마다 기준이 바뀔 수 있다

![스냅샷 유지 기간: RC vs RR](/learning/database/mvcc-visibility.svg)

*PostgreSQL 16의 일반 SELECT 예시입니다. READ COMMITTED와 REPEATABLE READ는 스냅샷 유지 범위가 다릅니다.*

T1은 하나의 트랜잭션이지만 두 SQL 문이 서로 다른 스냅샷을 사용할 수 있으므로 두 번째 SELECT는 그 사이 완료된 커밋을 볼 수 있습니다.

### REPEATABLE READ에서는 첫 쿼리 시점의 스냅샷을 유지한다

PostgreSQL `REPEATABLE READ`에서 트랜잭션 스냅샷이 `BEGIN` 명령 자체와 동시에 고정된다고 생각하면 안 됩니다. 공식 계약상 **첫 쿼리 또는 데이터 변경 SQL 문이 실행될 때** 스냅샷 기준이 정해지고, 이후 트랜잭션의 SQL 문들이 그 기준을 유지합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "REPEATABLE READ의 첫 쿼리 스냅샷 확정 시점",
  "description": "REPEATABLE READ 스냅샷은 BEGIN이 아니라 첫 쿼리 실행 시점에 확정되므로 BEGIN과 첫 SELECT 사이의 커밋은 반영되고, 이후 커밋은 트랜잭션 종료까지 차단된다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1 (REPEATABLE READ)", "role": "읽기 트랜잭션", "tone": "primary" },
      { "id": "db", "label": "DB (price)", "role": "행 버전", "tone": "neutral" },
      { "id": "t2", "label": "T2", "role": "갱신 트랜잭션", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "db", "label": "BEGIN ISOLATION LEVEL REPEATABLE READ", "detail": "트랜잭션 시작 (아직 스냅샷 미확정)", "kind": "request", "tone": "neutral" },
      { "from": "t2", "to": "db", "label": "UPDATE price = 12,000 및 COMMIT", "detail": "T1의 첫 쿼리 전에 커밋 완료", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "첫 SELECT price (스냅샷 S1 확정)", "detail": "이 시점에 트랜잭션 스냅샷 S1이 고정됨", "kind": "request", "tone": "primary" },
      { "from": "db", "to": "t1", "label": "12,000 반환", "detail": "첫 쿼리 이전 커밋 결과 반영", "kind": "response", "tone": "primary" },
      { "from": "t2", "to": "db", "label": "UPDATE price = 15,000 및 COMMIT", "detail": "S1 확정 이후에 발생한 새 커밋", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "db", "label": "두 번째 SELECT price", "detail": "기존 스냅샷 S1을 그대로 유지", "kind": "request", "tone": "success" },
      { "from": "db", "to": "t1", "label": "12,000 반환 (S1 기준)", "detail": "T2의 15,000 커밋은 보이지 않음", "kind": "response", "tone": "success" },
      { "from": "t1", "to": "db", "label": "COMMIT", "kind": "request", "tone": "neutral" }
    ]
  }
}
```

즉 `BEGIN`과 첫 SELECT 사이에 다른 트랜잭션이 커밋했다면 그 변경은 첫 스냅샷에 포함될 수 있습니다. 반면 첫 쿼리로 스냅샷이 정해진 뒤의 동시 커밋은 같은 REPEATABLE READ 트랜잭션의 후속 일반 SELECT에서 보이지 않습니다.

PostgreSQL REPEATABLE READ는 SQL 표준이 이 격리 수준에 최소한으로 요구하는 것보다 강하게 phantom read도 허용하지 않는 구현 특성이 있습니다. 다른 DBMS의 같은 이름 격리 수준과 세부 동작을 기계적으로 동일시하면 안 됩니다.

### PostgreSQL의 xmin·xmax와 커밋 상태를 함께 읽는다

PostgreSQL의 일반적인 heap tuple(행 버전)에는 이를 만든 트랜잭션의 ID인 `xmin`이 있고, 그 버전의 삭제·교체 등에 관계된 `xmax`도 있습니다. `UPDATE`는 기존 버전의 값을 그 자리에서 단순 덮어쓰기보다 **기존 버전을 더 이상 쓰지 않도록 표시하고 새 버전을 생성하는 방식**으로 이해하면 됩니다. 하지만 실제 읽기 가시성은 숫자 두 개만 비교하는 것이 아니라 **스냅샷에 기록된 진행 중 트랜잭션과 각 트랜잭션의 커밋/중단 상태**도 확인해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "xmin·xmax 튜플 버전과 커밋 상태별 가시성 판단",
  "description": "T20이 행을 UPDATE하면 기존 튜플에 xmax=T20이 기록되고 새 튜플(xmin=T20)이 생기며, 다른 트랜잭션의 관측 결과는 T20의 커밋 상태와 스냅샷 시점에 따라 결정된다.",
  "params": {
    "layers": [
      {
        "id": "before",
        "title": "UPDATE 전 튜플 (id=1, price=10,000)",
        "tone": "neutral",
        "nodes": [
          { "id": "orig", "label": "old tuple (초기)", "detail": "xmin=T10, xmax=없음, price=10,000", "tone": "neutral" }
        ]
      },
      {
        "id": "after",
        "title": "T20 UPDATE price=12,000 직후 공존 버전",
        "tone": "primary",
        "nodes": [
          { "id": "oldv", "label": "old tuple (10,000)", "detail": "xmin=T10, xmax=T20", "badge": "기존 버전", "tone": "warning" },
          { "id": "newv", "label": "new tuple (12,000)", "detail": "xmin=T20, xmax=없음", "badge": "새 버전", "tone": "primary" }
        ]
      },
      {
        "id": "observe",
        "title": "다른 트랜잭션의 일반 SELECT 관측 결과",
        "tone": "success",
        "nodes": [
          { "id": "uncomm", "label": "T20 미커밋", "detail": "old(10,000) 관측", "tone": "neutral" },
          { "id": "comm-s2", "label": "T20 COMMIT → 새 스냅샷 S2", "detail": "new(12,000) 관측", "tone": "success" },
          { "id": "rr-s1", "label": "이전 유지 RR 스냅샷 S1", "detail": "old(10,000) 유지", "tone": "warning" },
          { "id": "rb", "label": "T20 ROLLBACK", "detail": "new 무효, old(10,000) 계속 관측", "tone": "danger" }
        ]
      }
    ],
    "flows": [
      { "from": "orig", "to": "oldv", "label": "xmax=T20 표시", "tone": "warning" },
      { "from": "orig", "to": "newv", "label": "새 튜플 생성", "tone": "primary" },
      { "from": "oldv", "to": "uncomm", "label": "미커밋 시", "tone": "neutral" },
      { "from": "newv", "to": "comm-s2", "label": "커밋 후 S2", "tone": "success" },
      { "from": "oldv", "to": "rr-s1", "label": "S1 유지 시", "tone": "warning" },
      { "from": "oldv", "to": "rb", "label": "롤백 시", "tone": "danger" }
    ]
  }
}
```

위 표는 **다른 트랜잭션의 일반 SELECT**를 단순화한 것입니다. 변경한 T20 자신의 후속 읽기는 미커밋 상태라도 자신의 변경을 볼 수 있습니다. 또한 `xmax`는 삭제·갱신뿐 아니라 행 잠금 또는 다중 트랜잭션 잠금(MultiXact) 정보로도 사용되므로 **`xmax != 0`이면 반드시 삭제됐다고 판단하면 안 됩니다.** 실제 구현은 hint bit 등 다른 메타데이터와 상태도 사용합니다. 이 때문에 트랜잭션 ID의 단순 대소나 `xmin`/`xmax`의 값만으로 가시성을 계산하는 암기법은 위험합니다. [PostgreSQL heap page layout 문서](https://www.postgresql.org/docs/current/storage-page-layout.html)는 tuple header 위치와 생성/무효화 트랜잭션 필드를 설명합니다.

### 가시성과 최신성은 trade-off가 있다

오래 유지되는 스냅샷은 여러 쿼리가 같은 시점 기준으로 일관된 데이터를 보게 해주지만, 다른 트랜잭션의 최신 커밋을 즉시 반영하지 않습니다. 리포트처럼 일관된 스냅샷이 중요한 작업에는 유리하지만 “방금 다른 요청이 수정한 최신 상태”를 계속 봐야 하는 흐름에는 기대와 다를 수 있습니다.

### 스냅샷이 오래 살아 있으면 정리에도 영향을 준다

오래된 스냅샷이 아직 특정한 오래된 행 버전을 볼 수 있다면 VACUUM은 그 버전을 다른 모든 트랜잭션에 불필요하다고 단정할 수 없습니다. 따라서 오래 실행되는 트랜잭션은 단순히 연결 하나의 문제가 아니라 **dead tuple 회수와 테이블 팽창에도 영향을 줄 수 있습니다.**

스냅샷 가시성을 이해하는 가장 좋은 방법은 격리 수준 이름을 외우는 것이 아니라 시간 흐름에 **스냅샷이 실제로 확정되는 SQL 문, 다른 트랜잭션의 커밋 시점, 내가 읽은 버전**을 함께 표시하는 것입니다.
