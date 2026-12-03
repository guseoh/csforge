---
kind: concept
contentKey: computer-architecture.core.datapath-control.alu-datapath
topicContentKey: computer-architecture.core.datapath-control
slug: alu-datapath
title: "ALU와 데이터패스(ALU and Datapath)"
summary: "레지스터에서 읽은 값이 ALU·메모리 인터페이스·멀티플렉서를 지나 결과 상태로 기록되는 데이터패스를 명령어별로 추적한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2011sp/lecture/06-cpu-i-g.pdf"
    title: "Cornell CS 3410 Spring 2011: A Simple CPU"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "교육용 MIPS의 레지스터·ALU·메모리와 제어 경로를 확인한다."
    displayOrder: 1
    relationNote: "pp. 4, 8–15의 register file·ALU·control 배선을 따라간다. 교육용 MIPS 구현이다."
---
# ALU와 데이터패스(ALU and Datapath)

ISA가 `ADD`, `LOAD`, `STORE` 같은 명령어의 의미를 정의했다면 CPU 내부에는 그 의미를 실제 값의 이동으로 구현하는 경로가 필요하다. **데이터패스(datapath)** 는 레지스터, ALU, 멀티플렉서, 메모리 인터페이스처럼 데이터가 이동하고 변환되는 하드웨어 경로다.

ALU(Arithmetic Logic Unit)는 덧셈·뺄셈·논리 연산·비교 같은 계산을 수행한다. 하지만 CPU 전체가 ALU 하나로 이루어진 것은 아니다. ALU는 데이터패스의 한 구성 요소이고, 피연산자를 고르는 멀티플렉서와 값을 저장하는 레지스터 같은 요소가 함께 동작해야 명령어 하나의 결과가 만들어진다.

레지스터끼리 더하는 명령은 다음처럼 단순화할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "레지스터 덧셈(ADD) 명령어의 데이터패스 흐름",
  "description": "두 소스 레지스터 rs1과 rs2에서 읽은 값이 ALU 덧셈을 거쳐 결과 레지스터 rd에 기록된다.",
  "params": {
    "layers": [
      {
        "id": "src",
        "title": "피연산자 읽기",
        "tone": "neutral",
        "nodes": [
          { "id": "rs1", "label": "레지스터 rs1", "badge": "입력 A" },
          { "id": "rs2", "label": "레지스터 rs2", "badge": "입력 B" }
        ]
      },
      {
        "id": "exec",
        "title": "연산 수행",
        "tone": "primary",
        "nodes": [
          { "id": "alu", "label": "ALU (ADD)", "detail": "두 레지스터 값을 더해 산술 결과를 생성한다.", "tone": "primary" }
        ]
      },
      {
        "id": "wb",
        "title": "상태 기록",
        "tone": "success",
        "nodes": [
          { "id": "rd", "label": "목적지 레지스터 rd", "detail": "계산된 결과를 아키텍처 상태에 저장한다.", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "rs1", "to": "alu", "tone": "primary" },
      { "from": "rs2", "to": "alu", "tone": "primary" },
      { "from": "alu", "to": "rd", "label": "연산 결과", "tone": "success" }
    ]
  }
}
```

Load 명령에서는 같은 ALU가 최종 데이터가 아니라 메모리 주소를 계산하는 데 사용될 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "메모리 적재(LOAD) 명령어의 데이터패스 흐름",
  "description": "같은 ALU가 베이스 레지스터와 즉시값을 더해 메모리 주소를 계산하고, 해당 주소에서 읽은 데이터를 레지스터 rd에 기록한다.",
  "params": {
    "layers": [
      {
        "id": "src",
        "title": "주소 피연산자",
        "tone": "neutral",
        "nodes": [
          { "id": "base", "label": "베이스 레지스터", "badge": "기준 주소" },
          { "id": "imm", "label": "즉시값 (Immediate)", "badge": "오프셋" }
        ]
      },
      {
        "id": "exec",
        "title": "유효 주소 계산",
        "tone": "primary",
        "nodes": [
          { "id": "alu", "label": "ALU (ADD)", "detail": "베이스 주소와 오프셋을 더해 접근 주소를 만든다.", "tone": "primary" }
        ]
      },
      {
        "id": "mem",
        "title": "메모리 읽기",
        "tone": "warning",
        "nodes": [
          { "id": "dmem", "label": "데이터 메모리", "detail": "계산된 주소에서 데이터를 읽어온다.", "tone": "warning" }
        ]
      },
      {
        "id": "wb",
        "title": "레지스터 기록",
        "tone": "success",
        "nodes": [
          { "id": "rd", "label": "목적지 레지스터 rd", "detail": "메모리에서 읽은 값을 레지스터에 저장한다.", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "base", "to": "alu", "tone": "primary" },
      { "from": "imm", "to": "alu", "tone": "primary" },
      { "from": "alu", "to": "dmem", "label": "유효 주소", "tone": "warning" },
      { "from": "dmem", "to": "rd", "label": "적재 데이터", "tone": "success" }
    ]
  }
}
```

즉 같은 하드웨어 구성 요소를 여러 명령어가 공유하되 **어떤 값을 입력으로 선택하고 결과를 어디에 기록할지**가 달라진다. 이 선택을 다음 Concept의 제어 장치가 담당한다.

데이터패스 안에서도 계산하는 부분과 값을 기억하는 부분을 구분해야 한다. ALU와 멀티플렉서 같은 조합 논리는 현재 입력에 따라 출력을 만들고, 레지스터와 PC 같은 상태 요소는 클록을 기준으로 값을 보존한다.

데이터패스를 이해하는 핵심은 명령어 이름을 외우는 것이 아니라 **어떤 상태에서 값이 출발해 어떤 계산을 거쳐 어느 상태를 바꾸는지 경로를 그릴 수 있는 것**이다.

![ADD는 결과 값을, LOAD는 계산한 주소의 메모리 값을 기록합니다.](/learning/computer-architecture/alu-datapath.svg)

*ADD는 결과 값을, LOAD는 계산한 주소의 메모리 값을 기록합니다.*
