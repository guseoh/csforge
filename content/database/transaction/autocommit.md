---
kind: concept
contentKey: database.core.transaction.autocommit
topicContentKey: database.core.transaction
slug: autocommit
title: "자동 커밋(Autocommit)과 트랜잭션 경계"
summary: "명시적 BEGIN이 없어도 각 SQL 문이 트랜잭션 안에서 실행되는 PostgreSQL 동작을 이해하고, 여러 SQL 문을 하나의 원자적 경계로 묶어야 하는 경우를 구분한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.postgresql.org/docs/current/tutorial-transactions.html"
    title: "PostgreSQL Documentation: Transactions"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: SQL 문별 암시적 트랜잭션과 트랜잭션 블록 확인
---
# 자동 커밋(Autocommit)과 트랜잭션 경계

`BEGIN`을 쓰지 않았으니 트랜잭션이 없다고 생각하면 안 됩니다. PostgreSQL은 **모든 SQL 문을 트랜잭션 안에서 실행**합니다. 명시적인 `BEGIN`이 없는 SQL 문은 서버 관점에서 암시적 트랜잭션으로 실행되고, 성공하면 문장 끝에서 커밋되는 것처럼 동작합니다. PostgreSQL 문서도 이 동작을 흔히 autocommit이라고 부릅니다. 다만 simple query protocol로 여러 SQL 문을 하나의 메시지에 보내면 명시적 트랜잭션 제어가 없는 경우 한 암시적 트랜잭션으로 실행될 수 있습니다. 아래 예시는 클라이언트가 각 UPDATE를 별도 요청으로 실행하는 경우입니다.

다만 애플리케이션에서 보는 `autocommit` 설정은 JDBC 드라이버, 클라이언트 라이브러리, SQL 도구 같은 **클라이언트 계층의 트랜잭션 제어 정책**일 수 있습니다. 클라이언트가 여러 SQL 문 앞에 `BEGIN`을 자동으로 열거나 연결의 트랜잭션 모드를 제어할 수 있으므로, “PostgreSQL 서버의 암시적 SQL 문 트랜잭션”과 “JDBC/클라이언트의 autocommit 옵션”을 같은 설정 하나로 생각하지 않습니다.

```sql
UPDATE account SET balance = balance - 100 WHERE id = 1;
UPDATE account SET balance = balance + 100 WHERE id = 2;
```

두 SQL 문이 각각 별도 트랜잭션으로 커밋되면 첫 번째 UPDATE가 성공한 뒤 프로세스가 죽었을 때 돈이 빠져나가기만 한 상태가 남을 수 있습니다.

### 여러 SQL 문이 하나의 업무 상태 전이라면 경계를 묶는다

```sql
BEGIN;
UPDATE account SET balance = balance - 100 WHERE id = 1;
UPDATE account SET balance = balance + 100 WHERE id = 2;
COMMIT;
```

이 예시는 두 계좌가 존재한다고 가정한 트랜잭션 경계 설명입니다. 실제 송금에서는 잔액 조건, 영향받은 행 수, 금액 검증, 잠금 순서와 실패 시 롤백도 함께 설계해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "두 UPDATE를 하나의 트랜잭션 경계로 묶는 흐름",
  "description": "출금(statement 1)과 입금(statement 2)을 하나의 명시적 트랜잭션 안에 두어 둘 다 COMMIT되거나 둘 다 ROLLBACK되도록 보장한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "s1",
        "label": "statement 1 (계좌 1 차감)",
        "detail": "BEGIN 이후 첫 번째 UPDATE 실행",
        "tone": "primary"
      },
      {
        "id": "s2",
        "label": "statement 2 (계좌 2 입금)",
        "detail": "같은 트랜잭션 안에서 두 번째 UPDATE 실행",
        "tone": "primary"
      },
      {
        "id": "end",
        "label": "단일 트랜잭션 종료",
        "detail": "두 문장의 운명을 하나의 커밋·롤백 경계로 결정",
        "tone": "success",
        "branches": [
          { "label": "COMMIT", "condition": "모두 성공", "detail": "차감과 입금이 함께 확정", "tone": "success" },
          { "label": "ROLLBACK", "condition": "오류·중단", "detail": "두 변경 모두 취소", "tone": "danger" }
        ]
      }
    ]
  }
}
```

### 트랜잭션을 크게 잡을수록 좋은 것도 아니다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "외부 API 대기가 포함된 과도하게 긴 트랜잭션",
  "description": "트랜잭션 내부에 8초짜리 외부 API 호출이 끼어들면 그 시간 동안 DB 연결, 행 잠금, 스냅샷이 계속 점유되어 동시성 충돌과 풀 고갈을 유발한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "begin", "label": "BEGIN", "detail": "DB 연결 점유 시작", "tone": "neutral" },
      { "id": "rw1", "label": "SELECT / UPDATE", "detail": "행 잠금 및 스냅샷 획득", "tone": "primary" },
      { "id": "ext", "label": "외부 API 8초 대기", "detail": "연결·잠금·스냅샷을 유지한 채 장시간 블로킹", "badge": "병목 구간", "tone": "danger" },
      { "id": "rw2", "label": "추가 UPDATE", "detail": "응답 수신 후 후속 쓰기 수행", "tone": "warning" },
      { "id": "commit", "label": "COMMIT", "detail": "뒤늦게 잠금과 연결 반환", "tone": "neutral" }
    ]
  }
}
```

이렇게 오래 열린 트랜잭션은 DB 연결을 오래 점유하고 잠금이나 오래된 스냅샷을 유지해 다른 작업과 충돌할 수 있습니다. DB 원자성이 필요한 쓰기 범위와 외부 I/O를 분리할 수 있는지 검토해야 합니다.

### 프레임워크 트랜잭션도 결국 DB 경계로 내려간다

Spring `@Transactional`을 사용하면 Java 코드에서 BEGIN/COMMIT을 직접 쓰지 않더라도 트랜잭션 관리자가 연결의 트랜잭션을 관리합니다. 그래서 프레임워크 애노테이션과 DB 트랜잭션을 별개 세계로 외우기보다 **애플리케이션 유스케이스 경계가 JDBC 연결과 DB COMMIT/ROLLBACK으로 어떻게 연결되는지** 이해해야 합니다.

자동 커밋의 핵심은 설정 이름이 아니라 **현재 SQL 문들이 실제로 같은 커밋/롤백 경계에 속하는지**를 클라이언트와 DB 양쪽에서 추적하는 것입니다.
