---
kind: concept
contentKey: operating-systems.core.scheduling.round-robin
topicContentKey: operating-systems.core.scheduling
slug: round-robin
title: "라운드 로빈(Round Robin)"
summary: "실행 가능한 작업에 시간 할당량(time quantum)을 순환 배분할 때 응답성과 문맥 전환 비용이 어떻게 바뀌는지 설명한다."
level: 1
status: PUBLISHED
displayOrder: 60
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/Korean/07-cpu-sched.pdf"
    title: "OSTEP Korean: CPU Scheduling"
    referenceType: BOOK
    language: ko
    depth: section
    recommendation: "CPU 스케줄링의 평가 기준과 FCFS·SJF·Round Robin 같은 기본 정책이 서로 다른 목표와 비용을 갖는 이유를 확인한다."
    relationNote: "이 Concept에서는 time quantum 크기가 응답 시간·공정성과 문맥 전환 비용 사이의 절충을 만드는 과정을 확인한다."
    displayOrder: 1
---
# 라운드 로빈(Round Robin)

라운드 로빈(Round Robin, RR)은 실행 가능한 작업을 순서대로 배치하고 각 작업에 **시간 할당량(time quantum)**만큼 CPU를 준다. 할당 시간 안에 작업이 끝나지 않으면 선점한 뒤 큐 뒤로 보내므로 하나의 긴 작업이 CPU를 계속 독점하기 어렵다.

세 작업이 모두 실행할 일이 남아 있고 시간 할당량이 10 ms라면 다음 시뮬레이션처럼 정책과 퀀텀에 따라 실행 순서와 대기·응답 시간이 달라진다.

```csforge-viz
{"version":2,"family":"timeline","preset":"cpu-scheduling","title":"라운드 로빈과 퀀텀 크기 비교","description":"정책과 타임 퀀텀, 작업 실행 시간을 바꿔 평균 대기·응답 시간과 문맥 전환 횟수를 비교한다.","params":{"policies":["FCFS","SJF","RR","PRIORITY"],"defaultPolicy":"RR","quantum":{"default":10,"min":2,"max":30},"jobs":[{"id":"A","burst":30,"arrival":0,"priority":3},{"id":"B","burst":10,"arrival":0,"priority":1},{"id":"C","burst":10,"arrival":0,"priority":2}]},"checkpoint":{"prompt":"A(30ms), B(10ms), C(10ms)가 동시에 도착했을 때 RR 퀀텀을 5ms로 줄이면 B의 첫 응답 시간은?","answer":"5 ms (A가 0~5ms 실행된 직후 B가 5ms에 첫 CPU를 얻는다)"}}
```

![라운드 로빈이 시간 할당량마다 실행 가능한 작업을 순환시키는 흐름](/learning/operating-systems/round-robin-quantum.svg)

FCFS에서는 앞의 긴 작업이 끝날 때까지 뒤의 작업이 첫 CPU 실행 기회를 받지 못할 수 있지만, RR은 실행 가능한 작업에 비교적 이른 실행 기회를 반복해서 준다. 그래서 상호작용형 작업 부하에서 응답 시간과 실행 기회의 공정성을 개선하는 직관을 제공한다.

### 시간 할당량 크기가 절충을 만든다

시간 할당량이 매우 크면 한 작업이 오래 실행되므로 동작이 FCFS에 가까워진다. 반대로 너무 작으면 문맥 전환이 자주 발생해 유용한 계산보다 전환 비용의 비중이 커질 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "라운드 로빈 시간 할당량 크기에 따른 절충 비교이다",
  "description": "시간 할당량이 작으면 순환이 빨라 응답성이 좋아지지만 문맥 전환이 늘고, 크면 문맥 전환은 줄지만 첫 대기 시간이 길어질 수 있다.",
  "params": {
    "columns": [
      {
        "title": "작은 시간 할당량",
        "badge": "빠른 순환",
        "tone": "primary",
        "items": [
          {
            "label": "장점",
            "value": "여러 작업이 빠르게 번갈아 실행되어 체감 반응성이 높다.",
            "tone": "success"
          },
          {
            "label": "단점",
            "value": "선점과 문맥 전환 오버헤드가 자주 발생한다.",
            "tone": "warning"
          }
        ]
      },
      {
        "title": "큰 시간 할당량",
        "badge": "적은 전환",
        "tone": "warning",
        "items": [
          {
            "label": "장점",
            "value": "문맥 전환 횟수가 줄어 CPU 효율이 높아진다.",
            "tone": "success"
          },
          {
            "label": "단점",
            "value": "뒤에 대기하는 작업의 첫 응답까지 대기 시간이 길어져 FCFS에 가까워진다.",
            "tone": "danger"
          }
        ]
      }
    ]
  }
}
```

작업이 할당 시간을 항상 끝까지 쓰는 것도 아니다. CPU를 사용하다 I/O를 기다리게 되면 대기 상태로 이동하고 스케줄러는 다른 실행 가능한 작업을 실행할 수 있다.

RR은 모든 작업의 반환 시간을 최소화하는 정책이 아니다. 핵심은 **시간 할당량을 이용해 CPU 실행 기회를 나누면서 응답성·공정성과 문맥 전환 비용 사이에서 균형을 잡는 것**이다.
