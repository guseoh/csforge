---
kind: concept
contentKey: computer-architecture.core.performance.latency-throughput
topicContentKey: computer-architecture.core.performance
slug: latency-throughput
title: "지연 시간과 처리량(Latency and Throughput)"
summary: "단일 작업의 완료 지연 시간과 단위 시간 처리량을 분리하고 파이프라인·동시성이 둘을 다르게 바꾸는 이유를 설명한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://courses.cs.cornell.edu/cs3410/2026sp/notes/pipelining.html"
    title: "Cornell CS 3410 Spring 2026: Pipelining and Performance"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "명령어 수·CPI·클록 주기와 파이프라인 처리량을 비교한다."
    displayOrder: 1
    relationNote: "Performance of Pipelined Processors의 명령어 지연과 전체 처리량을 구분한다."
---
# 지연 시간과 처리량(Latency and Throughput)

성능이 `빠르다`는 말은 무엇이 빨라졌는지에 따라 의미가 달라진다. **지연 시간(latency)** 은 작업 하나가 시작해서 끝날 때까지 걸리는 시간이고, **처리량(throughput)** 은 일정 시간 동안 완료할 수 있는 작업 수다.

두 값은 관련되어 있지만 같은 지표는 아니다.

### 파이프라인은 처리량을 높여도 한 명령어의 지연 시간을 없애지 않는다

5-stage 파이프라인에서 명령어 하나는 여러 단계를 모두 지나야 한다. 첫 명령어의 결과가 나오기까지 여러 주기가 필요하지만 파이프라인이 채워진 뒤에는 서로 다른 명령어가 겹쳐 진행되어 이상적인 경우 매 주기마다 하나씩 완료될 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "5단계 파이프라인의 명령어 중첩 실행(I1~I3)",
  "description": "명령어 하나는 여전히 5주기(IF~WB)를 모두 거치지만, 파이프라인이 채워지면 서로 다른 명령어가 겹쳐 매 주기 완료 처리량이 높아진다.",
  "params": {
    "rows": [
      {
        "label": "I1 (Cycle 1~5)",
        "annotation": "지연 5 cycles",
        "cells": [
          { "value": "IF", "sublabel": "C1", "tone": "primary" },
          { "value": "ID", "sublabel": "C2", "tone": "primary" },
          { "value": "EX", "sublabel": "C3", "tone": "primary" },
          { "value": "MEM", "sublabel": "C4", "tone": "primary" },
          { "value": "WB", "sublabel": "C5 완료", "tone": "success" },
          { "value": "-", "sublabel": "C6" },
          { "value": "-", "sublabel": "C7" }
        ]
      },
      {
        "label": "I2 (Cycle 2~6)",
        "annotation": "C6 완료 (+1)",
        "cells": [
          { "value": "-", "sublabel": "C1" },
          { "value": "IF", "sublabel": "C2", "tone": "warning" },
          { "value": "ID", "sublabel": "C3", "tone": "warning" },
          { "value": "EX", "sublabel": "C4", "tone": "warning" },
          { "value": "MEM", "sublabel": "C5", "tone": "warning" },
          { "value": "WB", "sublabel": "C6 완료", "tone": "success" },
          { "value": "-", "sublabel": "C7" }
        ]
      },
      {
        "label": "I3 (Cycle 3~7)",
        "annotation": "C7 완료 (+1)",
        "cells": [
          { "value": "-", "sublabel": "C1" },
          { "value": "-", "sublabel": "C2" },
          { "value": "IF", "sublabel": "C3", "tone": "neutral" },
          { "value": "ID", "sublabel": "C4", "tone": "neutral" },
          { "value": "EX", "sublabel": "C5", "tone": "neutral" },
          { "value": "MEM", "sublabel": "C6", "tone": "neutral" },
          { "value": "WB", "sublabel": "C7 완료", "tone": "success" }
        ]
      }
    ]
  }
}
```

즉 한 명령어의 지연 시간과 전체 명령어 처리량은 다른 질문이다.

### 병렬로 더 많이 진행한다고 항상 지연 시간이 줄지는 않는다

독립적인 작업을 겹치면 사용하지 않는 하드웨어 자원을 활용해 처리량을 높일 수 있다. 하지만 실행 장치나 메모리 대역폭 같은 자원이 포화되면 추가 작업은 기다려야 한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "동시 작업 증가 시 자원 여유 여부에 따른 처리량과 지연 변화",
  "description": "하드웨어 자원에 여유가 있을 때는 작업을 늘릴수록 처리량이 증가하지만, 자원이 포화되면 대기열과 스톨이 늘어 지연 시간이 커진다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "load", "label": "동시 작업량 증가", "detail": "실행 장치와 메모리 대역폭에 더 많은 요청을 투입한다.", "tone": "primary",
        "branches": [
          { "label": "처리량(Throughput) 증가", "condition": "유휴 자원 존재", "detail": "남는 자원을 활용해 단위 시간당 완료 작업 수가 늘어난다.", "tone": "success" },
          { "label": "대기·스톨(Latency) 증가", "condition": "자원 포화 상태", "detail": "추가 요청이 대기열에 쌓여 개별 완료 지연 시간이 커진다.", "tone": "danger" }
        ]
      },
      { "id": "eval", "label": "지연 시간과 처리량 분리 평가", "detail": "개별 소요 시간과 초당 완료량을 구분해 병목을 진단한다.", "tone": "neutral" }
    ]
  }
}
```

따라서 성능을 비교할 때는 `몇 초 걸렸는가`와 `초당 몇 개를 완료했는가`를 분리해야 한다. 하드웨어 설계에서도 지연 시간을 줄이는 선택과 처리량을 높이는 선택이 항상 같은 것은 아니다.
