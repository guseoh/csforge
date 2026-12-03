---
kind: concept
contentKey: operating-systems.core.scheduling.sjf
topicContentKey: operating-systems.core.scheduling
slug: sjf
title: "최단 작업 우선(SJF)"
summary: "가장 짧은 예상 작업을 먼저 실행할 때 평균 대기 시간이 줄어드는 조건과 현실적 한계를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/Korean/07-cpu-sched.pdf"
    title: "OSTEP Korean: CPU Scheduling"
    referenceType: BOOK
    language: ko
    depth: section
    recommendation: "CPU 스케줄링의 평가 기준과 FCFS·SJF·Round Robin 같은 기본 정책이 서로 다른 목표와 비용을 갖는 이유를 확인한다."
    relationNote: "이 Concept에서는 SJF가 이상적인 작업 길이 정보 아래에서 평균 대기·반환 시간을 줄이는 이유와 실제 실행시간을 미리 알기 어렵다는 한계를 확인한다."
    displayOrder: 1
---
# 최단 작업 우선(SJF)

SJF(Shortest Job First)는 실행할 작업의 길이를 알고 있다고 가정하고 **가장 짧은 작업부터 선택**한다. 모든 작업이 동시에 도착하고 비선점(non-preemptive) 방식으로 끝까지 실행되며 각 작업의 CPU burst를 정확히 알고 있다는 조건에서는 평균 대기 시간과 반환 시간을 줄이는 기준점이 된다.

FCFS 예제를 그대로 사용하면 차이가 선명하다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "SJF 예시에서 비교할 세 작업의 실행 시간 구성이다",
  "description": "실행 시간이 A 100ms, B 10ms, C 10ms인 세 작업이 주어졌을 때 짧은 작업을 먼저 배치하는 기준이 된다.",
  "params": {
    "rows": [
      {
        "label": "입력 작업 길이",
        "annotation": "총 실행 시간 120 ms",
        "cells": [
          {
            "value": "A: 100 ms",
            "sublabel": "가장 긴 작업",
            "span": 4,
            "tone": "warning"
          },
          {
            "value": "B: 10 ms",
            "sublabel": "짧은 작업",
            "span": 1,
            "tone": "primary"
          },
          {
            "value": "C: 10 ms",
            "sublabel": "짧은 작업",
            "span": 1,
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

SJF는 B → C → A를 선택한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "SJF 실행 타임라인과 평균 대기 시간 감소 결과이다",
  "description": "짧은 작업 B와 C를 먼저 끝내고 A를 마지막에 실행하면 대기 시간이 0ms, 10ms, 20ms가 되어 평균 대기 시간이 10ms로 줄어든다.",
  "params": {
    "rows": [
      {
        "label": "CPU 실행 구간",
        "annotation": "평균 대기 시간 = (0 + 10 + 20) / 3 = 10 ms",
        "cells": [
          {
            "value": "B (0..10)",
            "sublabel": "대기 0 ms",
            "span": 1,
            "tone": "success"
          },
          {
            "value": "C (10..20)",
            "sublabel": "대기 10 ms",
            "span": 1,
            "tone": "success"
          },
          {
            "value": "A (20..120)",
            "sublabel": "대기 20 ms",
            "span": 5,
            "tone": "primary"
          }
        ],
        "groups": [
          {
            "label": "짧은 작업 우선 완료",
            "start": 0,
            "span": 2,
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

긴 A를 먼저 실행했던 FCFS보다 평균 대기 시간이 크게 줄어든다.

### 가장 큰 전제는 작업 시간을 미리 알아야 한다는 점이다

실제 스케줄러는 다음 CPU burst가 정확히 얼마인지 미리 알기 어렵다. 과거 실행 패턴을 이용해 추정할 수는 있지만 예측 오차가 생긴다. 그래서 SJF는 모든 운영체제가 그대로 구현하는 정책이라기보다 **작업 길이를 정확히 안다면 어떤 순서가 평균 완료 지표에 유리한지 보여주는 모델**로 이해하는 편이 좋다.

### 선점 여부는 별도의 선택이다

긴 작업이 이미 실행 중인데 더 짧은 작업이 새로 도착할 수 있다. 비선점 SJF라면 현재 작업이 끝날 때까지 기다린다. 남은 실행 시간이 더 짧은 작업으로 선점하는 방식은 SRTF/STCF 같은 선점형(preemptive) 변형으로 볼 수 있다.

### 평균이 좋아져도 공정성 문제는 남을 수 있다

짧은 작업이 계속 도착하면 긴 작업은 반복해서 뒤로 밀릴 수 있다. 평균 대기 시간은 좋아져도 특정 작업의 최대 대기 시간은 매우 커질 수 있다. SJF의 핵심은 **짧은 작업 우선이 평균 대기 시간을 줄일 수 있지만 정확한 작업 길이 정보와 공정성 사이의 절충을 요구한다는 점**이다.
