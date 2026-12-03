---
kind: concept
contentKey: computer-architecture.core.pipeline-ilp.forwarding-and-stall
topicContentKey: computer-architecture.core.pipeline-ilp
slug: forwarding-and-stall
title: "포워딩과 스톨(Forwarding and Stall)"
summary: "RAW 의존성에서 값이 준비되는 시점에 따라 포워딩으로 우회할지 파이프라인을 멈출지 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2018fa/schedule/slides/06-pipeline-bw.pdf"
    title: "Cornell CS 3410 Fall 2018: Pipelining"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "교육용 5단계 파이프라인의 hazard·forwarding·분기 예측 비용을 학습한다."
    displayOrder: 1
    relationNote: "pp. 59–72의 forwarding과 load-use stall을 확인한다. MEM→EX 직접 연결의 임계 경로 문제도 비교한다."
---
# 포워딩과 스톨(Forwarding and Stall)

RAW 의존성이 있다고 해서 항상 write-back이 끝날 때까지 기다려야 하는 것은 아니다. 앞 명령어의 결과가 레지스터 파일에는 아직 기록되지 않았더라도 ALU 출력처럼 파이프라인 내부의 다른 위치에는 이미 계산되어 있을 수 있다.

포워딩(forwarding) 또는 바이패싱(bypassing)은 이 값을 정상적인 write-back 경로까지 기다리지 않고 다음 명령어의 입력으로 직접 전달하는 방법이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "포워딩(Forwarding)을 통한 ALU 결과의 직접 우회 전달",
  "description": "생산자 명령어의 ALU 계산 결과를 레지스터 write-back까지 기다리지 않고 소비자 명령어의 ALU 입력으로 직접 우회 전달한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "prod", "label": "생산자 ALU 결과 생성", "badge": "EX 단계 완료", "detail": "레지스터 파일에는 아직 기록되지 않았지만 값은 이미 존재한다.", "tone": "primary" },
      { "id": "bypass", "label": "포워딩 경로로 직접 우회", "badge": "Write-Back 생략 대기", "detail": "파이프라인 내부 바이패스 경로로 결과 값을 즉시 전달한다.", "tone": "success" },
      { "id": "cons", "label": "소비자 ALU 입력 사용", "detail": "스톨 없이 다음 주기에 최신 피연산자로 연산을 수행한다.", "tone": "success" }
    ]
  }
}
```

포워딩은 의존성 자체를 없애는 것이 아니다. **이미 계산된 값을 더 이른 경로로 전달**해 기다리는 시간을 줄이는 방법이다.

### 아직 만들어지지 않은 값은 포워딩할 수 없다

대표적인 예가 load-use 의존성이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Load-Use 데이터 의존성 예시 (I1: load → I2: add)",
  "description": "I1의 load 결과가 메모리 단계(MEM) 후에야 준비되므로 바로 뒤 I2의 add가 r1을 필요로 할 때 포워딩만으로 해결할 수 없어 스톨이 필요하다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "i1", "label": "I1: load r1, 0(r2)", "badge": "MEM 단계 후 r1 준비", "detail": "EX에서 주소만 계산하고 실제 r1 값은 메모리 읽기 후에 나온다.", "tone": "primary" },
      { "id": "bubble", "label": "스톨 (Bubble 삽입)", "badge": "값 준비 대기", "detail": "아직 만들어지지 않은 값을 포워딩할 수 없어 I2 진행을 멈춘다.", "tone": "danger" },
      { "id": "i2", "label": "I2: add r3, r1, r4", "badge": "r1 확보 후 EX 수행", "detail": "메모리에서 읽은 r1 값을 전달받아 덧셈을 실행한다.", "tone": "success" }
    ]
  }
}
```

I1의 주소는 실행 단계에서 계산할 수 있지만 실제 `r1` 값은 메모리 접근이 끝나야 나온다. 단순한 5-stage 파이프라인에서 I2가 바로 다음 주기에 그 값을 필요로 한다면, 아직 존재하지 않는 값을 포워딩할 수는 없다.

이 경우 파이프라인은 I2의 진행을 잠시 멈추고 bubble을 넣는다. 이것이 스톨이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "RAW 의존성에서 값 준비 시점에 따른 포워딩과 스톨 선택",
  "description": "필요한 시점에 값이 파이프라인 내부에 이미 계산되어 있으면 포워딩으로 우회하고, 아직 값이 만들어지지 않았으면 스톨로 대기한다.",
  "params": {
    "columns": [
      {
        "title": "값이 이미 준비된 경우",
        "badge": "Forwarding",
        "tone": "success",
        "items": [
          { "label": "대응 방식", "value": "파이프라인 내부 우회 경로로 소비자 입력에 직접 전달" },
          { "label": "성능 영향", "value": "추가 대기(bubble) 없이 연속 실행 가능", "tone": "success" }
        ]
      },
      {
        "title": "값이 아직 없는 경우",
        "badge": "Stall 후 진행",
        "tone": "warning",
        "items": [
          { "label": "대응 방식", "value": "값이 생성될 때까지 파이프라인에 bubble을 넣어 대기" },
          { "label": "성능 영향", "value": "정확성을 위해 처리량 일부를 양보", "tone": "warning" }
        ]
      }
    ]
  }
}
```

### 스톨은 정확성을 위한 대기다

스톨이 생기면 유효한 명령어가 진행하지 못하는 주기가 생겨 처리량이 떨어진다. 그렇다고 의존성을 무시하면 오래된 피연산자를 사용하게 되므로 정확성을 위해 필요한 대기는 반드시 지켜야 한다.

![값이 준비된 시점과 소비자의 EX 시점을 비교합니다.](/learning/computer-architecture/load-use-stall.svg)

*값이 준비된 시점과 소비자의 EX 시점을 비교합니다.*

그림의 고전적 5단계 모델에서는 ADD의 결과가 cycle 3의 EX 종료 때 준비되어 다음 SUB의 cycle 4 EX로 전달된다. 반면 LW의 결과는 cycle 4의 MEM 종료 때 준비되므로 바로 뒤 ADD의 ID를 한 주기 유지하고 EX를 cycle 5로 미룬다. 이 비교는 각 단계가 한 주기이고 메모리 읽기가 지연되지 않으며 해당 forwarding 경로가 존재할 때 성립한다.

정확히 몇 주기를 기다리는지는 파이프라인 구조와 메모리 지연 시간에 따라 달라진다. `load 다음은 항상 1 cycle stall` 같은 규칙은 특정 교육용 파이프라인 모델의 결과이지 모든 CPU의 보장은 아니다.

더 복잡한 CPU는 독립적인 다른 명령어를 먼저 실행해 이 대기 시간을 숨길 수 있다. 하지만 실제 값에 의존하는 명령어는 결국 생산자의 결과가 준비될 때까지 기다려야 한다.
