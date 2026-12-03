---
kind: concept
contentKey: database.core.isolation.serializable
topicContentKey: database.core.isolation
slug: serializable
title: "SERIALIZABLE과 transaction 재시도"
summary: "동시 실행의 읽기·쓰기 관측이 어떤 직렬 실행과 동등하도록 보장하는 SERIALIZABLE의 목표와 PostgreSQL serialization 실패가 정상적인 경쟁 결과일 수 있어 전체 transaction 재시도가 필요함을 이해한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/transaction-iso.html#XACT-SERIALIZABLE"
    title: "PostgreSQL Documentation: Serializable Isolation Level"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: Serializable Snapshot Isolation과 serialization anomaly 방지 확인
  - url: "https://www.postgresql.org/docs/current/mvcc-serialization-failure-handling.html"
    title: "PostgreSQL Documentation: Serialization Failure Handling"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: SQLSTATE 40001과 전체 transaction 재시도 지침 확인
---
# SERIALIZABLE과 transaction 재시도

SERIALIZABLE은 모든 transaction을 물리적으로 한 줄로 세워 실행한다는 뜻이 아닙니다. 여러 transaction을 동시에 실행하되 **각 transaction이 관측한 read와 최종 write를 포함한 전체 실행이 어떤 serial order로 하나씩 실행한 것과 동등하도록** 만드는 가장 강한 표준 isolation 수준입니다. 최종 DB 값만 우연히 같으면 된다는 뜻이 아닙니다.

두 의사가 각각 “현재 당직 의사가 최소 2명인지” 확인하고 자기 당직을 해제하는 상황을 생각해 봅시다.

![SERIALIZABLE: 쓰기 편향을 중단](/learning/database/isolation-serializable.svg)

*PostgreSQL 16의 SSI 사례입니다. 한 트랜잭션이 중단될 수 있지만 어떤 트랜잭션인지는 고정되지 않습니다.*

각자 읽은 시점에는 규칙을 만족하지만 둘 다 commit하면 당직이 0명이 됩니다. 반면 실제 serial execution이라면 첫 transaction이 한 명을 해제한 뒤 두 번째 transaction은 당직 1명을 읽어 같은 결정을 내릴 수 없습니다. 따라서 이 concurrent history는 그대로 두면 어떤 올바른 serial order와도 같은 관측·결정으로 설명할 수 없습니다.

### PostgreSQL은 위험한 의존 관계를 감지해 한 transaction을 실패시킬 수 있다

PostgreSQL의 SERIALIZABLE은 Serializable Snapshot Isolation을 사용해 concurrent transaction 사이의 read/write dependency를 추적합니다. 이 의존 관계가 serialization anomaly를 만들 수 있는 패턴이 되면 transaction 하나를 `serialization_failure`로 중단할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "SSI 충돌 감지와 트랜잭션 재시도 흐름",
  "description": "PostgreSQL SERIALIZABLE은 동시 트랜잭션 간의 읽기·쓰기 의존성을 추적해 직렬화 이상 위험이 감지되면 한쪽을 중단하고, 애플리케이션의 전체 재시도를 통해 직렬 가능한 이력만 커밋한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "concurrent",
        "label": "T1·T2 동시 실행",
        "detail": "각 트랜잭션이 스냅샷을 읽고 쓰기를 수행",
        "badge": "SSI 추적",
        "tone": "primary"
      },
      {
        "id": "detect",
        "label": "의존성 패턴 판정",
        "detail": "rw-dependency 순환 등 위험 패턴 여부 검사",
        "tone": "warning",
        "branches": [
          {
            "label": "직렬 가능 이력",
            "condition": "충돌 없음",
            "detail": "정상 COMMIT",
            "tone": "success"
          },
          {
            "label": "한 트랜잭션 abort",
            "condition": "unsafe dependency",
            "detail": "SQLSTATE 40001 반환",
            "tone": "danger"
          }
        ]
      },
      {
        "id": "retry",
        "label": "트랜잭션 전체 재시도",
        "detail": "새 스냅샷으로 비즈니스 판단부터 재실행",
        "badge": "App Retry",
        "tone": "primary"
      },
      {
        "id": "commit",
        "label": "직렬 가능 이력만 커밋",
        "detail": "어떤 직렬 실행과도 동등한 결과 보장",
        "tone": "success"
      }
    ]
  }
}
```

이 실패는 “DB가 망가졌다”가 아니라 **강한 isolation을 지키기 위해 의도적으로 한 작업을 되돌린 결과**입니다.

### 재시도는 transaction 전체를 다시 실행한다

재시도 시 snapshot과 앞선 SELECT 결과가 달라질 수 있으므로 마지막 UPDATE만 다시 보내는 것이 아니라 **어떤 SQL을 실행할지 결정하는 application logic까지 포함해 transaction 전체를 처음부터 재실행**해야 합니다. PostgreSQL 공식 문서도 이 때문에 server가 자동으로 안전한 전체 재시도를 제공할 수 없다고 설명합니다.

```java
for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
        runWholeTransaction();
        return;
    } catch (SerializationFailure e) {
        if (attempt == MAX_RETRIES) {
            throw e; // 재시도 예산 소진: 호출자에게 실패 전달
        }
        backoff(attempt); // 다음 재시도가 있을 때만 대기
    }
}
```

이 코드는 재시도 경계를 보여 주기 위한 의사 Java 코드이며, 실제 `SerializationFailure` 유형 및 transaction 시작·종료는 사용하는 Spring/드라이버 계약에 맞춰야 합니다. 마지막 시도도 실패하면 예외를 호출자에게 전달하여 **성공으로 오인하지 않게** 하고, backoff는 다시 시도할 때만 실행합니다. 운영에서는 재시도 소진을 관측하고 계속 충돌한다면 요청에 명시적으로 실패를 돌려줘야 합니다.

실제 구현에서는 Spring exception translation, SQLSTATE `40001`, retry 횟수/backoff와 side effect 존재 여부를 확인해야 합니다. transaction 내부에서 외부 이메일이나 결제를 이미 전송했다면 단순 재시도가 중복 side effect를 만들 수 있습니다. 재시도 가능한 DB transaction과 외부 side effect의 idempotency 경계를 따로 설계해야 합니다.

### 강한 isolation도 직접적인 schema invariant를 대체하지는 않는다

“email은 유일해야 한다” 같은 직접적인 invariant는 UNIQUE constraint가 더 명확합니다. SERIALIZABLE을 사용하더라도 schema constraint, atomic update, explicit lock 중 가장 단순하고 직접적인 보호 수단을 먼저 검토합니다.

SERIALIZABLE은 편한 만능 버튼이 아니라 **concurrent execution을 어떤 serial execution과 같은 관측·결과로 제한하는 대신 conflict abort와 retry 비용을 받아들이는 선택**입니다.
