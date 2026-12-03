---
kind: concept
contentKey: operating-systems.core.synchronization.monitor
topicContentKey: operating-systems.core.synchronization
slug: monitor
title: "모니터(Monitor)"
summary: "공유 상태와 상호 배제, 조건 대기를 하나의 동기화 추상화로 묶는 모니터를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf"
    title: "Operating Systems: Three Easy Pieces — Condition Variables"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "condition variable이 mutex와 함께 predicate wait/signal protocol을 구성하는 방식을 확인한다."
    displayOrder: 1
---
# 모니터(Monitor)

락과 조건 변수를 여러 호출자가 제각각 조합하면 어떤 상태를 어느 락 아래에서 바꿔야 하는지, 어떤 조건에서 언제 신호를 보내야 하는지가 쉽게 흩어진다. **모니터는 공유 상태, 그 상태를 조작하는 연산, 상호 배제와 조건 대기 규칙을 하나의 추상화 안에 묶는 방식**이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "보호 상태·연산·상호 배제·조건 대기를 하나로 묶은 모니터 구조이다",
  "description": "모니터는 공유 상태와 이를 다루는 연산(operation A, B)을 상호 배제와 조건 동기화 경계 안에 캡슐화한다.",
  "params": {
    "layers": [
      {
        "id": "state",
        "title": "보호되는 공유 상태",
        "tone": "primary",
        "nodes": [
          {
            "id": "pstate",
            "label": "protected state",
            "detail": "외부에서 직접 접근할 수 없는 캡슐화된 데이터",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "ops",
        "title": "모니터 진입 연산",
        "tone": "success",
        "nodes": [
          {
            "id": "op-a",
            "label": "operation A",
            "detail": "상태를 안전하게 읽고 수정하는 메서드"
          },
          {
            "id": "op-b",
            "label": "operation B",
            "detail": "조건에 따라 대기하거나 신호를 보내는 메서드"
          }
        ]
      },
      {
        "id": "sync",
        "title": "내장 동기화 메커니즘",
        "tone": "warning",
        "nodes": [
          {
            "id": "mech",
            "label": "mutual exclusion + condition",
            "detail": "한 번에 하나의 실행 흐름만 진입하고 조건 대기 지원",
            "tone": "warning"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "op-a",
        "to": "pstate",
        "label": "상태 접근"
      },
      {
        "from": "op-b",
        "to": "pstate",
        "label": "상태 접근"
      },
      {
        "from": "mech",
        "to": "ops",
        "label": "상호 배제·조건 제어",
        "tone": "warning"
      }
    ]
  }
}
```

예를 들어 크기가 제한된 버퍼(bounded buffer) 모니터는 큐와 용량을 내부 상태로 소유하고, `enqueue`와 `dequeue` 안에서 `notFull`, `notEmpty` 같은 조건을 함께 관리할 수 있다.

### 상태의 소유자와 동기화 규칙의 소유자를 맞춘다

호출자가 내부 락 순서를 직접 조립하지 않고 모니터가 제공하는 연산을 사용하게 하면 불변 조건과 동기화 규칙을 같은 추상화 경계에 둘 수 있다. 이 점이 단순히 락 코드를 숨기는 것보다 중요하다.

다만 모니터라고 해서 경쟁 상태와 진행성 문제가 자동으로 사라지는 것은 아니다. 내부 가변 상태를 밖으로 직접 노출하거나 모니터 규칙을 우회하는 접근이 있다면 불변 조건이 깨질 수 있다. 조건 대기 역시 깨어난 뒤 조건을 다시 확인하는 규칙이 필요하다.

Java의 intrinsic lock과 `wait`/`notify`는 모니터 방식 동기화의 한 예가 될 수 있지만, 일반적인 모니터 개념을 특정 언어 키워드 하나와 완전히 동일시하면 안 된다.

모니터의 핵심은 **공유 상태와 그 상태를 보호하는 동기화 규칙을 하나의 추상화 경계 안에 함께 두는 것**이다.
