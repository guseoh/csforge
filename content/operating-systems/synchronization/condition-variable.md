---
kind: concept
contentKey: operating-systems.core.synchronization.condition-variable
topicContentKey: operating-systems.core.synchronization
slug: condition-variable
title: "조건 변수(Condition Variable)"
summary: "공유 조건이 참이 될 때까지 뮤텍스를 놓고 기다린 뒤 다시 획득해 조건을 재검사하는 조건 변수의 동작을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf"
    title: "Operating Systems: Three Easy Pieces — Condition Variables"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "condition variable이 mutex와 함께 predicate wait/signal protocol을 구성하는 방식을 확인한다."
    displayOrder: 1
  - url: "https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html"
    title: "pthread_cond_wait(3p) — POSIX manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "condition wait가 mutex release·대기·재획득을 연결하는 POSIX semantics를 확인한다."
    displayOrder: 2
---
# 조건 변수(Condition Variable)

뮤텍스는 임계 구역의 동시 진입을 막지만, `큐가 비어 있지 않다`처럼 **공유 상태가 특정 조건을 만족할 때까지 기다리는 문제**를 직접 표현하지는 않는다. 조건 변수는 이런 조건(predicate)이 바뀔 때까지 실행 흐름을 재우고, 상태가 변했을 때 다시 검사할 기회를 주는 동기화 도구다.

### 기다리려면 뮤텍스를 놓아야 한다

소비자가 빈 큐를 확인한 뒤 뮤텍스를 계속 잡고 기다리면 생산자도 같은 뮤텍스를 얻지 못해 항목을 넣을 수 없다. 그래서 조건 변수의 `wait`는 뮤텍스 해제와 대기 진입을 경쟁에 안전하게 연결하고, 깨어나 복귀하기 전에 같은 뮤텍스를 다시 획득한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "소비자와 생산자가 조건 변수로 락 해제·대기·신호를 주고받는 흐름이다",
  "description": "소비자가 큐가 비어 있음을 보고 wait(cond, lock)로 뮤텍스를 놓으며 잠들면, 생산자가 락을 얻어 항목을 넣고 signal(cond)로 깨운 뒤 소비자가 락을 재획득한다.",
  "params": {
    "participants": [
      {
        "id": "cons",
        "label": "Consumer",
        "role": "조건 대기",
        "tone": "primary"
      },
      {
        "id": "cond",
        "label": "Mutex + CondVar",
        "role": "동기화 객체",
        "tone": "warning"
      },
      {
        "id": "prod",
        "label": "Producer",
        "role": "항목 생산",
        "tone": "success"
      }
    ],
    "steps": [
      {
        "from": "cons",
        "to": "cond",
        "label": "lock 획득 후 큐 비어 있음 확인",
        "kind": "request",
        "tone": "primary"
      },
      {
        "from": "cons",
        "to": "cond",
        "label": "wait(cond, lock): 락 해제 + 대기 진입",
        "kind": "request",
        "tone": "warning"
      },
      {
        "from": "prod",
        "to": "cond",
        "label": "lock 획득 및 큐에 item 추가",
        "kind": "request",
        "tone": "success"
      },
      {
        "from": "prod",
        "to": "cond",
        "label": "signal(cond) 후 unlock",
        "kind": "async",
        "tone": "success"
      },
      {
        "from": "cond",
        "to": "cons",
        "label": "깨어남 + lock 재획득",
        "kind": "response",
        "tone": "primary"
      },
      {
        "from": "cons",
        "to": "cons",
        "label": "while 루프에서 큐 조건 재확인",
        "kind": "self",
        "tone": "primary"
      }
    ]
  }
}
```

![Condition variable의 wait, signal, mutex 재획득 흐름](/learning/operating-systems/condition-variable-wait-signal.svg)

### 깨어났다고 조건이 참인 것은 아니다

대기 중인 스레드가 깨어났더라도 다른 스레드가 먼저 상태를 바꿨을 수 있고, API가 가짜 깨움(spurious wakeup)을 허용할 수도 있다. 따라서 조건 변수는 보통 다음 형태로 사용한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "조건 변수 대기 시 while 루프로 조건을 재검사하는 안전 패턴이다",
  "description": "깨어난 시점에 조건이 여전히 참이라는 보장이 없으므로 반드시 while 루프로 predicate를 다시 검사한 뒤 임계 영역 작업을 진행한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "lock",
        "label": "뮤텍스 lock 획득",
        "detail": "공유 조건(predicate)을 안전하게 읽기 위해 락을 잡는다.",
        "tone": "neutral"
      },
      {
        "id": "loop",
        "label": "while (predicate가 거짓) 검사",
        "detail": "허위 기상이나 다른 스레드의 선점에 대비해 반복 검사한다.",
        "tone": "primary",
        "branches": [
          {
            "condition": "거짓",
            "label": "wait(cond, lock) 호출",
            "detail": "락을 풀고 대기한 뒤 깨어나면 락을 재획득해 조건을 재검사한다.",
            "tone": "warning"
          },
          {
            "condition": "참",
            "label": "루프 탈출 및 작업 진행",
            "detail": "조건이 보장된 상태에서 공유 상태를 처리한다.",
            "tone": "success"
          }
        ]
      },
      {
        "id": "unlock",
        "label": "뮤텍스 unlock 해제",
        "detail": "작업 완료 후 락을 반환한다.",
        "tone": "neutral"
      }
    ]
  }
}
```

예를 들어 소비자 C1을 깨운 직후 다른 소비자 C2가 먼저 뮤텍스를 획득하여 큐의 마지막 항목을 꺼낼 수 있다. C1이 뮤텍스를 다시 획득했을 때 큐는 다시 비어 있으므로 `if`로 한 번만 확인했다면 빈 큐에서 꺼내는 오류가 생긴다. `while`이라면 조건을 다시 검사하고 대기한다. `signal`은 자원 자체를 예약해 주는 것이 아니라 **상태가 바뀌었을 수 있으니 보호된 조건을 다시 확인하라는 통지**에 가깝다.

조건 변수의 핵심은 **조건을 보호하는 뮤텍스와 wait/signal을 하나의 규칙으로 사용해, 조건이 거짓일 때 CPU를 낭비하지 않고 기다렸다가 뮤텍스를 다시 획득한 뒤 조건을 재검사하는 것**이다.
