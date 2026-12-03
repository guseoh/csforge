---
kind: concept
contentKey: database.core.isolation.read-committed
topicContentKey: database.core.isolation
slug: read-committed
title: "PostgreSQL READ COMMITTED의 statement snapshot"
summary: "PostgreSQL 기본 격리 수준에서 각 command가 시작 시점 snapshot을 사용한다는 점과 같은 transaction 안의 두 SELECT가 서로 다른 commit 결과를 볼 수 있음을 이해한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.postgresql.org/docs/current/transaction-iso.html#XACT-READ-COMMITTED"
    title: "PostgreSQL Documentation: Read Committed Isolation Level"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: statement 시작 시 snapshot과 concurrent UPDATE 재평가 동작 확인
---
# PostgreSQL READ COMMITTED의 statement snapshot

PostgreSQL의 기본 isolation level은 READ COMMITTED입니다. 이름만 보면 “commit된 것만 읽는다” 정도로 이해하기 쉽지만, 실무에서 더 중요한 특징은 **각 SQL command가 시작될 때 자기 snapshot을 얻는다**는 점입니다.

![READ COMMITTED: 문장별 스냅샷](/learning/database/isolation-read-committed.svg)

*PostgreSQL 16의 일반 SELECT 예시입니다. READ COMMITTED에서는 각 SQL 문이 별도의 스냅샷을 사용합니다.*

T1이 같은 transaction 안에 있어도 두 SELECT의 시작 시점이 다르기 때문에 두 번째 SELECT는 T2의 commit을 볼 수 있습니다.

```csforge-viz
{"version":2,"family":"compare","preset":"isolation-levels","title":"READ COMMITTED vs REPEATABLE READ 동시 실행 비교","description":"같은 T1·T2 인터리빙이 두 격리 수준에서 어떤 결과를 관측하는지 시점별로 비교한다.","params":{"scenario":"non-repeatable-read","levels":["READ_COMMITTED","REPEATABLE_READ"]},"checkpoint":{"prompt":"T2가 balance를 500으로 커밋한 뒤 T1이 같은 행을 다시 SELECT하면 두 격리 수준은 각각 얼마를 읽는가?","answer":"READ COMMITTED는 새 문장 스냅샷으로 500을 읽고, REPEATABLE READ는 트랜잭션 스냅샷을 유지해 1000을 읽는다."}}
```

### 한 statement 안에서는 일관된 snapshot을 본다

하나의 SELECT가 실행되는 도중 다른 transaction이 commit했다고 해서 같은 SELECT의 앞쪽 row와 뒤쪽 row가 서로 다른 snapshot을 보는 식으로 움직이지는 않습니다. statement가 시작할 때 정한 snapshot 기준으로 visible row를 읽습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "READ COMMITTED 문장 스냅샷 수명",
  "description": "하나의 SELECT 실행 도중에는 시작 시점의 스냅샷 S를 끝까지 유지하며, 중간에 발생한 T2의 COMMIT은 다음 문장의 새 스냅샷부터 관측된다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1", "role": "조회 트랜잭션", "tone": "primary" },
      { "id": "snap", "label": "스냅샷 관리자", "role": "MVCC Snapshot", "tone": "neutral" },
      { "id": "t2", "label": "T2", "role": "갱신 트랜잭션", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "snap", "label": "첫 번째 SELECT 시작 (snapshot S 획득)", "detail": "문장 시작 시점 기준 스냅샷 S를 고정", "kind": "request", "tone": "primary" },
      { "from": "t2", "to": "snap", "label": "T2 COMMIT 완료", "detail": "T1의 SELECT 실행 도중 새 버전 커밋", "kind": "async", "tone": "warning" },
      { "from": "snap", "to": "t1", "label": "SELECT 종료까지 snapshot S 유지", "detail": "실행 중인 문장에서는 T2 커밋이 보이지 않음", "kind": "response", "tone": "success" },
      { "from": "t1", "to": "snap", "label": "다음 statement 시작 (새 snapshot S2)", "detail": "새 스냅샷을 얻으므로 T2의 COMMIT 결과 관측 가능", "kind": "request", "tone": "primary" }
    ]
  }
}
```

### concurrent UPDATE는 단순 snapshot read보다 더 복잡하다

READ COMMITTED에서 UPDATE 대상 row가 다른 transaction에 의해 이미 수정되고 아직 끝나지 않았다면 기다릴 수 있습니다. 상대 transaction이 commit한 뒤에는 **업데이트된 row version에 WHERE 조건을 다시 평가**해 여전히 대상인지 확인합니다. 그래서 SELECT로 먼저 읽은 값을 그대로 신뢰한 애플리케이션 read-modify-write와 SQL 자체의 UPDATE 동작을 구분해야 합니다.

### transaction이 있다고 반복 조회 값이 고정되는 것은 아니다

Spring service에 `@Transactional`이 붙었다는 사실만 보고 같은 method 안의 모든 SELECT가 같은 결과를 본다고 생각하면 틀릴 수 있습니다. 실제 DB isolation level이 READ COMMITTED라면 statement마다 새 snapshot을 사용할 수 있습니다.

이 특성은 최신 commit을 빨리 보고 싶은 일반 CRUD에는 실용적이지만, 여러 query가 **같은 시점의 일관된 snapshot**을 전제로 계산해야 한다면 REPEATABLE READ나 다른 설계를 검토할 수 있습니다.

READ COMMITTED를 이해하는 핵심은 “dirty read를 막는다” 하나가 아니라 **snapshot lifetime이 transaction이 아니라 statement라는 점**입니다.
