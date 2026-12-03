---
kind: concept
contentKey: operating-systems.core.deadlock.livelock
topicContentKey: operating-systems.core.deadlock
slug: livelock
title: "라이브락(Livelock)"
summary: "실행 흐름은 계속 움직이지만 서로의 반응이 반복되어 실제 목표 작업이 완료되지 않는 라이브락을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf"
    title: "Operating Systems: Three Easy Pieces — Common Concurrency Problems"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "deadlock의 dependency cycle, Coffman conditions와 prevention 전략을 확인한다."
    displayOrder: 1
  - url: "https://docs.oracle.com/javase/tutorial/essential/concurrency/starvelive.html"
    title: "Starvation and Livelock (The Java Tutorials)"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Java concurrency 예시를 통해 starvation과 livelock의 liveness 차이를 확인한다."
    displayOrder: 2
---
# 라이브락(Livelock)

라이브락에서는 실행 흐름이 블로킹된 채 멈춰 있지 않다. 계속 재시도하거나 양보하고 상태도 바뀌지만, **서로의 반응이 반복되면서 실제 목표 작업은 완료되지 않는다.**

두 작업자가 충돌할 때마다 둘 다 즉시 물러났다가 같은 시점에 다시 시도한다고 하자.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "교착 상태 · 라이브락 · 지터 재시도 비교",
  "description": "라이브락은 CPU와 상태 전이가 계속 일어나지만 대칭적인 재시도로 인해 유효한 완료가 0에 머무른다는 점에서 교착 상태와 다르다.",
  "params": {
    "columns": [
      {
        "title": "교착 상태 (Deadlock)",
        "badge": "활동 멈춤",
        "tone": "danger",
        "summary": "서로가 가진 자원을 기다리며 블로킹 상태로 완전히 정지한다.",
        "items": [
          { "label": "CPU / 상태 변화", "value": "없음 (대기 큐에 묶임)", "tone": "danger" },
          { "label": "유효한 진행", "value": "0 (외부 개입 전까지 영구 정지)", "tone": "danger" }
        ]
      },
      {
        "title": "라이브락 (Livelock)",
        "badge": "대칭 재시도 반복",
        "tone": "warning",
        "summary": "W1·W2가 충돌 → 양보 → 동시 재시도를 끝없이 반복한다.",
        "items": [
          { "label": "CPU / 상태 변화", "value": "높음 (계속 재시도·상태 변경)", "tone": "warning" },
          { "label": "유효한 진행", "value": "0 또는 극도로 낮음", "tone": "danger" }
        ]
      },
      {
        "title": "지수 백오프 + 지터",
        "badge": "대칭성 깨기",
        "tone": "success",
        "summary": "무작위 지연(jitter)으로 재시도 시점을 어긋나게 만들어 한쪽이 먼저 통과한다.",
        "items": [
          { "label": "CPU / 상태 변화", "value": "충돌 직후 일시적 재시도", "tone": "primary" },
          { "label": "유효한 진행", "value": "충돌 해소 후 정상 완료", "tone": "success" }
        ]
      }
    ]
  }
}
```

CPU 활동과 상태 변화는 계속 보이지만 유효한 진행은 없다.

### 같은 반응을 반복하면 충돌도 반복될 수 있다

여러 실행 흐름이 실패할 때마다 같은 시점과 같은 방식으로 다시 시도하면 처음의 충돌 패턴이 그대로 재생될 수 있다. 지수 백오프(backoff)나 지터(jitter)처럼 재시도 시점을 다르게 만드는 방법은 이런 대칭성을 깨 한쪽이 먼저 진행할 가능성을 높일 수 있다.

### 교착 상태와는 실행 활동이 다르다

| 상태 | 실행 활동 | 유효한 진행 |
| --- | --- | --- |
| 교착 상태 | 서로 기다리며 멈춤 | 없음 |
| 라이브락 | 재시도·상태 변경이 계속됨 | 없음 또는 매우 낮음 |
| 정상 재시도 | 일시적으로 재시도 | 결국 완료하거나 실패 |

라이브락의 핵심은 **실행이 계속 움직인다는 사실과 시스템이 실제 목표를 향해 진행한다는 사실은 다르다는 점**이다.
