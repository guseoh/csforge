---
kind: concept
contentKey: computer-architecture.core.performance.cpu-time
topicContentKey: computer-architecture.core.performance
slug: cpu-time
title: "CPU 실행 시간(CPU Time)"
summary: "CPU 실행 시간과 경과 시간을 구분하고 CPU가 실제 명령어를 실행한 시간을 해석한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://courses.cs.cornell.edu/cs3410/2026sp/notes/pipelining.html"
    title: "Cornell CS 3410 Spring 2026: Pipelining and Performance"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "명령어 수·CPI·클록 주기와 파이프라인 처리량을 비교한다."
    displayOrder: 1
    relationNote: "Iron Law of Processor Performance의 IC × CPI × clock period를 확인한다. I/O 대기를 포함한 wall time과 구분한다."
---
# CPU 실행 시간(CPU Time)

경과 시간(elapsed time)은 작업을 시작한 순간부터 끝날 때까지 실제로 흐른 전체 시간이다. 반면 CPU 실행 시간은 그중 CPU가 해당 프로그램의 명령어를 실행하는 데 사용한 시간에 초점을 둔다.

프로그램이 입출력을 기다리거나 스케줄러에 의해 실행되지 않는 동안에도 경과 시간은 흐르지만 그 시간이 모두 CPU 실행 시간에 포함되는 것은 아니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "경과 시간(Elapsed Time)과 CPU 실행 시간의 구성 구분",
  "description": "경과 시간에는 CPU 명령어 실행 시간뿐만 아니라 I/O 대기, 스케줄러 대기, 기타 대기 시간이 모두 포함된다.",
  "params": {
    "layers": [
      {
        "id": "wall",
        "title": "전체 경과 시간 (Elapsed / Wall Time)",
        "subtitle": "작업 시작부터 완료까지 실제로 흐른 시간",
        "tone": "primary",
        "nodes": [
          { "id": "total", "label": "전체 경과 시간", "tone": "primary" }
        ]
      },
      {
        "id": "parts",
        "title": "세부 구성 요소",
        "tone": "neutral",
        "nodes": [
          { "id": "cpu", "label": "CPU 명령어 실행", "badge": "CPU Time", "tone": "success" },
          { "id": "io", "label": "I/O 대기", "badge": "대기 시간", "tone": "warning" },
          { "id": "sched", "label": "스케줄러 대기", "badge": "대기 시간", "tone": "warning" },
          { "id": "other", "label": "기타 대기", "badge": "대기 시간" }
        ]
      }
    ],
    "flows": [
      { "from": "total", "to": "cpu", "tone": "success" },
      { "from": "total", "to": "io", "tone": "warning" },
      { "from": "total", "to": "sched", "tone": "warning" },
      { "from": "total", "to": "other", "tone": "neutral" }
    ]
  }
}
```

### CPU 실행 시간은 주기 수와 클록으로 표현할 수 있다

단순한 하드웨어 모델에서는 다음 관계를 사용할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "CPU 주기 수와 클록을 이용한 CPU 실행 시간 계산",
  "description": "CPU 실행 시간은 소비된 CPU 주기 수에 한 주기 시간(cycle time)을 곱하거나 클록 주파수(clock rate)로 나누어 구한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "cyc", "label": "CPU Cycles", "badge": "총 소비 주기 수", "detail": "캐시 미스·분기 실패·스톨이 늘면 주기 수가 증가한다.", "tone": "primary" },
      { "id": "clk", "label": "× Cycle Time (÷ Clock Rate)", "badge": "클록 기준 환산", "detail": "한 주기의 시간 길이를 곱하거나 초당 주파수로 나눈다.", "tone": "warning" },
      { "id": "res", "label": "CPU Time", "badge": "순수 CPU 실행 시간", "detail": "주기 수와 클록이 함께 최종 CPU 실행 시간을 결정한다.", "tone": "success" }
    ]
  }
}
```

같은 프로그램이라도 캐시 미스, 분기 예측 실패, 의존성 스톨이 늘어나면 필요한 주기 수가 많아질 수 있다. 그래서 같은 클록 주파수라고 CPU 실행 시간까지 같아지는 것은 아니다.

반대로 클록 주파수가 높아져도 메모리를 기다리는 스톨까지 같은 비율로 줄어드는 것은 아니다.

### CPU 사용률과도 구분한다

CPU 사용률은 일정 시간 동안 CPU 자원이 얼마나 사용되었는지를 나타내는 지표다. 여러 코어를 동시에 사용하는 프로그램이라면 실제 시간 1초 동안 누적 CPU 실행 시간이 1초보다 클 수도 있다.

따라서 `CPU가 80% 사용됐다`는 말과 `작업 시간의 80%가 CPU 계산이었다`는 말을 같은 의미로 사용하면 안 된다.

CPU 성능을 분석할 때는 경과 시간, CPU 실행 시간, 주기 수를 각각 다른 측정 경계로 본다. 다음 Concept에서는 CPU 실행 시간을 명령어 수, CPI와 클록으로 더 세분화한다.
