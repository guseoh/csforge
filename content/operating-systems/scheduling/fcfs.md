---
kind: concept
contentKey: operating-systems.core.scheduling.fcfs
topicContentKey: operating-systems.core.scheduling
slug: fcfs
title: "선착순 스케줄링(FCFS)"
summary: "도착 순서대로 실행하는 정책의 단순성과 호송 효과(convoy effect)를 실제 대기 시간으로 설명한다."
level: 1
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/Korean/07-cpu-sched.pdf"
    title: "OSTEP Korean: CPU Scheduling"
    referenceType: BOOK
    language: ko
    depth: section
    recommendation: "CPU 스케줄링의 평가 기준과 FCFS·SJF·Round Robin 같은 기본 정책이 서로 다른 목표와 비용을 갖는 이유를 확인한다."
    relationNote: "이 Concept에서는 FCFS의 도착 순서 정책과 convoy effect가 대기 시간·반환 시간에 미치는 영향을 확인한다."
    displayOrder: 1
---
# 선착순 스케줄링(FCFS)

FCFS(First Come, First Served)는 준비 큐(ready queue)에 먼저 들어온 작업을 먼저 실행하는 가장 단순한 스케줄링 모델 중 하나다. 구현과 실행 순서가 이해하기 쉽지만 작업 길이를 고려하지 않기 때문에 앞의 긴 작업이 뒤의 짧은 작업을 오래 기다리게 할 수 있다.

단일 논리 CPU에서 세 작업이 동시에 도착하고 CPU 버스트를 끝까지 실행하며 문맥 전환 비용은 무시한다고 하자.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "FCFS 예시에서 도착한 세 작업의 실행 시간 구성이다",
  "description": "긴 작업 A(100ms) 뒤에 짧은 작업 B(10ms)와 C(10ms)가 도착한 입력 조건이다.",
  "params": {
    "rows": [
      {
        "label": "도착 작업 길이",
        "annotation": "총 실행 시간 120 ms",
        "cells": [
          {
            "value": "A: 100 ms",
            "sublabel": "긴 작업",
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

A → B → C 순서로 실행하면 다음과 같다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "FCFS 실행 타임라인과 호위 효과로 증가한 대기 시간이다",
  "description": "A가 0~100ms를 먼저 점유하면서 B는 100ms, C는 110ms를 기다리게 되어 평균 대기 시간이 70ms로 커진다.",
  "params": {
    "rows": [
      {
        "label": "CPU 실행 구간",
        "annotation": "평균 대기 시간 = (0 + 100 + 110) / 3 = 70 ms",
        "cells": [
          {
            "value": "A (0..100)",
            "sublabel": "대기 0 ms",
            "span": 5,
            "tone": "warning"
          },
          {
            "value": "B (100..110)",
            "sublabel": "대기 100 ms",
            "span": 1,
            "tone": "danger"
          },
          {
            "value": "C (110..120)",
            "sublabel": "대기 110 ms",
            "span": 1,
            "tone": "danger"
          }
        ],
        "groups": [
          {
            "label": "짧은 작업의 긴 대기(호위 효과)",
            "start": 1,
            "span": 2,
            "tone": "danger"
          }
        ]
      }
    ]
  }
}
```

![FCFS와 SJF의 비례 시간축 및 평균 대기 시간 비교](/learning/operating-systems/fcfs-sjf-timeline.svg)

*동일한 작업 집합을 단일 CPU에서 실행하는 비선점 모델입니다. 준비 큐의 초기 순서는 FCFS에서 A, B, C이고 SJF의 B/C 동률은 B를 먼저 선택한다고 가정합니다.*

짧은 B와 C는 실행 자체는 각각 10 ms면 끝나지만 앞의 A 때문에 오래 기다린다. 이런 현상을 **호송 효과(convoy effect)**라고 한다.

### 단순한 순서 정책의 한계다

FCFS가 잘못된 정책이라는 뜻은 아니다. 작업 길이가 비슷하고 도착 순서를 보존하는 단순한 정책이 중요하다면 충분히 합리적일 수 있다. 문제는 도착 순서가 작업의 비용이나 응답 중요도를 전혀 반영하지 않는다는 데 있다.

전통적인 FCFS 설명은 보통 비선점(non-preemptive) 모델을 가정한다. 한 작업이 CPU를 잡으면 CPU 버스트가 끝날 때까지 실행되므로 앞의 긴 작업이 뒤의 모든 작업의 대기 시간에 직접 영향을 준다.

FCFS의 핵심은 FIFO 정의 자체가 아니라 **작업 시간 차이를 고려하지 않는 도착 순서 정책이 평균 대기 시간과 반환 시간을 크게 악화시킬 수 있다는 점**이다.
