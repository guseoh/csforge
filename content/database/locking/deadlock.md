---
kind: concept
contentKey: database.core.locking.deadlock
topicContentKey: database.core.locking
slug: deadlock
title: "교착 상태(Deadlock)와 잠금 순서"
summary: "두 트랜잭션이 서로 상대가 가진 잠금을 기다리는 순환을 시간 흐름으로 이해하고 PostgreSQL이 교착 상태를 감지해 하나를 중단하는 이유와 일관된 잠금 순서의 예방 효과를 판단한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-DEADLOCKS"
    title: "PostgreSQL Documentation: Deadlocks"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: 교착 상태의 대기 순환, 감지와 트랜잭션 중단 확인
---
# 교착 상태(Deadlock)와 잠금 순서

두 트랜잭션이 각각 다른 행을 먼저 잠근 뒤 상대 행을 기다리면 둘 다 스스로는 진행할 수 없는 순환이 만들어집니다.

![교착 상태: 잠금 대기의 순환](/learning/database/locking-deadlock.svg)

*PostgreSQL 16에서 서로 다른 행 잠금의 대기 관계가 순환하는 경우를 단순화했습니다.*

누군가 양보하지 않으면 무한 대기입니다. PostgreSQL은 교착 상태를 감지하면 트랜잭션 하나를 중단해 순환을 끊습니다.

### 교착 상태는 단순 잠금 타임아웃과 다르다

일반 잠금 대기는 상대 트랜잭션이 곧 커밋하면 정상적으로 풀릴 수 있습니다. 교착 상태는 기다림 관계가 순환이므로 **아무도 스스로 진행해 잠금을 놓을 수 없습니다.**

### 동일한 자원 순서가 강력한 예방책이다

송금에서 항상 작은 계좌 ID부터 잠근다고 정하면 두 트랜잭션이 반대 순서로 잠금을 잡는 상황을 줄일 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "계좌 ID 오름차순 잠금 규칙으로 교착 상태 예방",
  "description": "송금 방향과 무관하게 항상 작은 account id부터 잠그면 두 번째 트랜잭션이 첫 자원(계좌 1)에서 대기하므로 대기 순환이 생기지 않는다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "Transfer 1→2", "role": "트랜잭션 1", "tone": "primary" },
      { "id": "a1", "label": "계좌 1", "role": "id=1 (먼저 잠금)", "tone": "neutral" },
      { "id": "a2", "label": "계좌 2", "role": "id=2 (나중 잠금)", "tone": "neutral" },
      { "id": "t2", "label": "Transfer 2→1", "role": "트랜잭션 2", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "a1", "label": "lock 계좌 1 획득", "detail": "오름차순 규칙에 따라 id=1부터 잠금", "kind": "request", "tone": "primary" },
      { "from": "t2", "to": "a1", "label": "lock 계좌 1 요청 (대기)", "detail": "계좌 2를 먼저 잡지 않고 id=1에서 대기해 순환 차단", "kind": "request", "tone": "warning" },
      { "from": "t1", "to": "a2", "label": "lock 계좌 2 획득 및 COMMIT", "detail": "두 계좌 갱신 후 잠금 모두 해제", "kind": "request", "tone": "success" },
      { "from": "t2", "to": "a1", "label": "lock 계좌 1 획득", "detail": "대기 해제 후 순서대로 진행", "kind": "response", "tone": "primary" },
      { "from": "t2", "to": "a2", "label": "lock 계좌 2 획득 및 COMMIT", "detail": "교착 상태 없이 정상 완료", "kind": "request", "tone": "success" }
    ]
  }
}
```

두 번째 트랜잭션은 처음부터 계좌 1에서 기다리므로 순환이 생기지 않습니다.

### 애플리케이션은 중단 가능성을 처리해야 한다

교착 상태의 희생 트랜잭션은 롤백됩니다. 사용자는 일부만 성공한 상태를 봐서는 안 되고, 재시도 가능한 작업이라면 전체 트랜잭션 재시도를 검토할 수 있습니다. 다만 외부 부수 효과가 트랜잭션 중간에 있었다면 단순 재시도는 중복 문제를 만들 수 있습니다.

### 모든 교착 상태를 제거하려고 거대한 잠금 하나를 잡는 것도 문제다

전역적으로 모든 작업을 한 순서로 직렬화하면 교착 상태는 줄지만 동시성도 사라집니다. 잠금 범위와 순서를 실제 경합 패턴에 맞추는 것이 중요합니다.

교착 상태 분석에서는 스택 트레이스 한 줄보다 **누가 어떤 잠금을 보유하고 무엇을 기다렸는지 대기 그래프(wait-for graph)를 복원하는 것**이 핵심입니다.
