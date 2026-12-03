---
kind: concept
contentKey: computer-architecture.core.device-io.interrupt-exception-trap
topicContentKey: computer-architecture.core.device-io
slug: interrupt-exception-trap
title: "인터럽트·예외와 트랩(Interrupt, Exception and Trap)"
summary: "인터럽트와 예외의 발생 원인을 구분하고 둘이 트랩 진입을 통해 핸들러로 제어를 넘기는 관계를 설명한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://docs.riscv.org/reference/isa/v20240411/unpriv/intro.html"
    title: "RISC-V Unprivileged ISA: Introduction"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "exception·interrupt의 원인과 trap handler로의 transfer 관계를 확인한다."
    displayOrder: 1
---
# 인터럽트·예외와 트랩(Interrupt, Exception and Trap)

CPU가 현재 명령어 흐름을 실행하던 중 다른 핸들러로 제어를 넘겨야 하는 사건이 생길 수 있다. 이때 원인이 현재 명령어 바깥에서 비동기적으로 들어왔는지, 현재 명령어 실행 자체에서 발생했는지 먼저 구분하면 인터럽트와 예외를 이해하기 쉽다.

### 인터럽트는 외부에서 비동기적으로 들어온다

타이머 만료나 장치 완료처럼 현재 실행 중인 명령어와 직접 관계없이 발생하는 이벤트를 인터럽트라고 한다. CPU는 아키텍처가 정한 조건과 시점에 인터럽트를 받아 핸들러로 제어를 옮긴다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "외부 이벤트에 의한 비동기 인터럽트 대기(Pending)",
  "description": "CPU가 명령어를 정상 실행하는 도중 장치나 타이머 이벤트가 외부에서 비동기적으로 들어와 인터럽트 대기 상태가 된다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "exec", "label": "CPU 명령어 실행 중", "detail": "현재 명령어 흐름을 순차적으로 처리한다.", "tone": "primary" },
      { "id": "evt", "label": "외부 장치·타이머 이벤트", "badge": "비동기 발생", "detail": "현재 명령어와 무관하게 외부 하드웨어에서 신호가 발생한다.", "tone": "warning" },
      { "id": "pend", "label": "인터럽트 대기 (Pending)", "detail": "아키텍처 조건과 시점에 맞춰 CPU가 수용할 때까지 대기한다.", "tone": "danger" }
    ]
  }
}
```

### 예외는 현재 명령어와 연결된다

잘못된 명령어, 주소 변환 오류, 권한 오류처럼 현재 명령어를 처리하는 과정에서 발생한 조건은 예외로 분류할 수 있다. 소프트웨어가 명시적으로 트랩을 요청하는 명령어도 아키텍처에 따라 예외 범주에 포함될 수 있다.

### 트랩은 원인 이름이 아니라 핸들러로 들어가는 제어 이전이다

인터럽트와 예외를 `interrupt / exception / trap`이라는 세 개의 동급 원인으로 외우면 경계가 흐려진다. RISC-V 문맥에서는 인터럽트나 예외가 발생해 트랩 핸들러로 제어가 전달되는 사건을 트랩이라고 설명할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "인터럽트·예외의 발생 원인과 트랩 진입 관계",
  "description": "비동기 인터럽트와 동기 예외는 서로 다른 발생 원인이지만 모두 트랩 진입을 거쳐 핸들러로 제어를 넘긴다.",
  "params": {
    "layers": [
      {
        "id": "cause",
        "title": "발생 원인",
        "tone": "warning",
        "nodes": [
          { "id": "intr", "label": "비동기 인터럽트", "detail": "타이머·장치 완료 등 외부 이벤트로 발생한다.", "tone": "warning" },
          { "id": "excp", "label": "동기 예외", "detail": "현재 명령어 실행 중 오류나 명시적 트랩으로 발생한다.", "tone": "danger" }
        ]
      },
      {
        "id": "entry",
        "title": "제어 이전 메커니즘",
        "tone": "primary",
        "nodes": [
          { "id": "trap", "label": "트랩 진입 (Trap Entry)", "detail": "원인과 재개 PC 등 아키텍처 상태를 보존하며 제어를 넘긴다.", "tone": "primary" }
        ]
      },
      {
        "id": "proc",
        "title": "처리 주체",
        "tone": "success",
        "nodes": [
          { "id": "hdlr", "label": "트랩 핸들러", "detail": "원인을 판별해 처리한 뒤 재개 또는 종료를 결정한다.", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "intr", "to": "trap", "tone": "warning" },
      { "from": "excp", "to": "trap", "tone": "danger" },
      { "from": "trap", "to": "hdlr", "label": "제어 이전", "tone": "primary" }
    ]
  }
}
```

트랩 진입에서는 원인과 재개에 필요한 PC 같은 아키텍처 상태가 보존된다. 이후 핸들러가 원인을 처리하고 원래 실행을 재개할지 종료할지는 예외 종류와 OS 정책에 따라 달라진다.

정확히 어느 명령어에서 재개하는지, 어떤 권한 수준으로 진입하는지, 어떤 상태를 하드웨어가 자동 보존하는지는 ISA와 privileged architecture의 규칙을 따라야 한다. 다음 Concept에서는 이 핸들러 진입의 상태 변화를 더 구체적으로 본다.
