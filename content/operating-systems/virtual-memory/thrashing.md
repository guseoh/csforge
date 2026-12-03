---
kind: concept
contentKey: operating-systems.core.virtual-memory.thrashing
topicContentKey: operating-systems.core.virtual-memory
slug: thrashing
title: "스래싱(Thrashing)"
summary: "작업 집합을 메모리에 유지하지 못해 페이지 폴트와 I/O가 실제 실행을 압도하는 상태를 설명한다."
level: 3
status: PUBLISHED
displayOrder: 80
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf"
    title: "Beyond Physical Memory: Policies"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "replacement policy와 locality가 hit/miss 및 working-set 유지에 미치는 영향을 확인한다."
    displayOrder: 1
---
# 스래싱(Thrashing)

스래싱은 현재 작업 집합을 물리 메모리에 안정적으로 유지하지 못해 **페이지를 가져오고 내보내는 작업이 실제 애플리케이션 실행보다 더 큰 비중을 차지하는 상태**다. 페이지 폴트가 존재한다는 사실만으로 스래싱이라고 부르지는 않는다.

![작업 집합을 담지 못해 페이지 내보내기와 페이지 폴트가 반복되고 유효한 작업이 줄어드는 스래싱 순환](/learning/operating-systems/thrashing-loop.svg)

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "state-machine",
  "title": "작업 집합이 가용 프레임을 초과할 때 반복되는 스래싱 악순환이다",
  "description": "활성 페이지 축출 → 즉시 재필요 → 페이지 폴트 및 page-in → 또 다른 활성 페이지 축출이 순환하며 시스템이 실제 계산 대신 페이징만 반복한다.",
  "params": {
    "states": [
      {
        "id": "over",
        "label": "작업 집합 초과",
        "description": "working set이 가용 프레임 수를 넘어선 상태",
        "initial": true,
        "tone": "warning"
      },
      {
        "id": "evict",
        "label": "활성 페이지 축출",
        "description": "당장 필요한 다른 페이지를 메모리에서 내보냄",
        "tone": "danger"
      },
      {
        "id": "reneed",
        "label": "곧 다시 필요",
        "description": "방금 축출한 페이지에 실행 흐름이 다시 접근함",
        "tone": "warning"
      },
      {
        "id": "fault",
        "label": "페이지 폴트 / page-in",
        "description": "디스크에서 페이지를 다시 읽어 오기 위해 대기함",
        "tone": "danger"
      }
    ],
    "transitions": [
      {
        "from": "over",
        "to": "evict",
        "trigger": "프레임 부족",
        "detail": "새 페이지를 올리기 위해 활성 페이지를 밀어낸다.",
        "tone": "danger"
      },
      {
        "from": "evict",
        "to": "reneed",
        "trigger": "지역성 재접근",
        "detail": "작업 집합 내 페이지이므로 곧 다시 참조된다.",
        "tone": "warning"
      },
      {
        "from": "reneed",
        "to": "fault",
        "trigger": "미상주 접근",
        "detail": "페이지 폴트와 느린 page-in I/O가 발생한다.",
        "tone": "danger"
      },
      {
        "from": "fault",
        "to": "evict",
        "trigger": "또 다른 활성 페이지 축출",
        "detail": "빈 프레임이 없어 악순환이 끝없이 반복된다.",
        "tone": "danger"
      }
    ]
  }
}
```

### 메모리 압박이 심하면 유효한 작업이 줄어든다

여러 프로세스가 서로의 활발한 페이지를 계속 밀어내면 페이지 폴트 처리와 저장 장치 I/O를 기다리는 시간이 늘어난다. CPU가 실제 애플리케이션 명령을 실행하는 시간은 줄고 메모리 관리 작업이 실행의 큰 부분을 차지할 수 있다.

이때 CPU 활용률이 낮다는 사실만 보고 프로세스 수를 더 늘리면 전체 작업 집합의 합이 더 커져 오히려 상황을 악화시킬 수 있다.

### 페이지 교체 정책만으로 해결할 수 없는 이유

동시에 필요한 작업 집합의 총합이 사용 가능한 물리 메모리보다 훨씬 크다면 교체 대상을 조금 더 잘 고르는 것만으로는 필요한 페이지를 모두 유지할 수 없다. 이 경우에는 동시에 상주시켜야 하는 작업 집합을 줄이거나, 동시에 실행하는 작업 부하 수를 줄이거나, 메모리 용량 자체를 늘리는 식으로 수요와 용량의 관계를 바꿔야 한다.

스래싱의 핵심은 **페이지 폴트 수가 많다는 현상 자체가 아니라, 작업 집합을 유지하지 못해 페이지 내보내기와 폴트가 서로를 반복시키면서 유효한 실행이 크게 줄어드는 상태**라는 점이다.