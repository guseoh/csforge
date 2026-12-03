---
kind: concept
contentKey: operating-systems.core.io.readiness-vs-completion
topicContentKey: operating-systems.core.io
slug: readiness-vs-completion
title: "준비 알림과 완료 통지(Readiness and Completion)"
summary: "I/O를 지금 시도할 수 있다는 준비 상태(readiness)와 이미 제출한 연산의 결과가 나온 완료(completion)를 구분한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://man7.org/linux/man-pages/man7/epoll.7.html"
    title: "epoll(7) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux readiness model에서 interest list와 ready list, level/edge-triggered semantics를 확인한다."
    displayOrder: 1
---
# 준비 알림과 완료 통지(Readiness and Completion)

준비 알림(readiness)과 완료 통지(completion)는 모두 I/O 사건을 알려주지만 **그 사건이 의미하는 상태가 다르다.**

![준비 알림과 완료 통지 모델의 제어 흐름 차이](/learning/operating-systems/readiness-vs-completion.svg)

### 준비 알림은 `지금 시도할 조건`을 알려준다

읽기 가능(readable) 이벤트가 왔다는 것은 현재 `read()`를 시도하면 진행할 조건이 있다는 뜻이다. 애플리케이션은 이벤트를 받은 뒤 실제 `read()`를 호출한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "준비 알림(Readiness) 기반 읽기 처리 흐름이다",
  "description": "커널이 fd가 읽기 가능함을 알리면 애플리케이션이 직접 read()를 호출해 바이트·EOF·오류·EAGAIN을 처리하는 모델이다.",
  "params": {
    "participants": [
      {
        "id": "kernel",
        "label": "커널",
        "role": "준비 상태 감시",
        "tone": "neutral"
      },
      {
        "id": "app",
        "label": "애플리케이션",
        "role": "I/O 직접 호출",
        "tone": "primary"
      }
    ],
    "steps": [
      {
        "from": "kernel",
        "to": "app",
        "label": "준비 알림: fd 읽기 가능",
        "kind": "async",
        "tone": "primary"
      },
      {
        "from": "app",
        "to": "kernel",
        "label": "read() 호출",
        "kind": "request",
        "tone": "primary"
      },
      {
        "from": "kernel",
        "to": "app",
        "label": "바이트 / EOF / 오류 / EAGAIN 반환",
        "kind": "response",
        "tone": "success"
      }
    ]
  }
}
```

준비됐다고 해서 애플리케이션 메시지 전체가 도착했다는 뜻은 아니다. 현재 준비된 일부 바이트만 읽을 수도 있다.

### 완료 통지는 `제출한 연산의 결과`를 알려준다

완료 기반 모델에서는 애플리케이션이 먼저 읽기·쓰기 연산을 제출하고, 나중에 그 **특정 연산의 결과**를 받는다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "완료 통지(Completion) 기반 읽기 처리 흐름이다",
  "description": "애플리케이션이 버퍼와 길이를 지정해 read 연산을 제출하면 커널이 I/O를 진행한 뒤 완료 결과를 통지하는 모델이다.",
  "params": {
    "participants": [
      {
        "id": "app",
        "label": "애플리케이션",
        "role": "연산 제출",
        "tone": "primary"
      },
      {
        "id": "kernel",
        "label": "커널·I/O 계층",
        "role": "비동기 수행",
        "tone": "success"
      }
    ],
    "steps": [
      {
        "from": "app",
        "to": "kernel",
        "label": "read(buffer, N) 연산 제출",
        "kind": "request",
        "tone": "primary"
      },
      {
        "from": "kernel",
        "to": "kernel",
        "label": "비동기 I/O 진행 및 버퍼 채우기",
        "kind": "self",
        "tone": "warning"
      },
      {
        "from": "kernel",
        "to": "app",
        "label": "완료 결과 수신",
        "kind": "async",
        "tone": "success"
      }
    ]
  }
}
```

이 경우 버퍼와 연산 식별 정보는 완료 결과를 받을 때까지 적절한 생명주기를 유지해야 한다.

### 둘 다 애플리케이션 수준의 작업 완료와는 다르다

준비 이벤트 하나나 I/O 완료 결과 하나가 프로토콜 메시지, 파일 전체 처리, 비즈니스 요청 전체가 끝났다는 뜻은 아니다. 추가 읽기·쓰기가 필요할 수 있다.

핵심은 **준비 알림에서는 이벤트를 받은 뒤 애플리케이션이 I/O를 시도하고, 완료 통지에서는 I/O를 먼저 제출한 뒤 그 결과를 이벤트로 받는다는 차이**다.