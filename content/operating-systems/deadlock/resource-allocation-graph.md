---
kind: concept
contentKey: operating-systems.core.deadlock.resource-allocation-graph
topicContentKey: operating-systems.core.deadlock
slug: resource-allocation-graph
title: "자원 할당 그래프(Resource Allocation Graph)"
summary: "프로세스와 자원의 요청·할당 관계를 그래프로 나타내 순환 의존과 교착 가능성을 추적한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.cs.uic.edu/~jbell/CourseNotes/OperatingSystems/7_Deadlocks.html"
    title: "Operating Systems: Deadlocks — UIC Course Notes"
    referenceType: COURSE
    language: en
    depth: section
    recommendation: "resource-allocation graph, safe state, Banker avoidance와 deadlock detection/recovery를 확인한다."
    displayOrder: 1
  - url: "https://d2.naver.com/helloworld/10963"
    title: "스레드 덤프 분석하기"
    referenceType: COMPANY_TECH_BLOG
    language: ko
    depth: article
    recommendation: "JVM thread dump에서 lock owner와 waiter를 연결해 deadlock cycle을 해석하는 실제 사례를 확인한다."
    displayOrder: 2
---
# 자원 할당 그래프(Resource Allocation Graph)

자원 할당 그래프는 **누가 어떤 자원을 요청하고, 어떤 자원이 누구에게 할당되어 있는지**를 방향 간선으로 표현해 교착 상태의 의존 관계를 추적하는 모델이다.

기본 간선은 다음처럼 읽는다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "자원 할당 그래프의 요청 간선과 할당 간선이다",
  "description": "프로세스에서 자원으로 향하는 간선은 요청(request)을, 자원에서 프로세스로 향하는 간선은 할당(allocated)을 나타낸다.",
  "params": {
    "layers": [
      {
        "id": "proc",
        "title": "프로세스 정점",
        "tone": "primary",
        "nodes": [
          {
            "id": "p",
            "label": "프로세스 P",
            "detail": "자원을 요청하거나 보유하는 실행 주체",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "res",
        "title": "자원 정점",
        "tone": "neutral",
        "nodes": [
          {
            "id": "r",
            "label": "자원 R",
            "detail": "프로세스에 할당되는 시스템 자원",
            "tone": "warning"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "p",
        "to": "r",
        "label": "request(요청)",
        "tone": "warning"
      },
      {
        "from": "r",
        "to": "p",
        "label": "allocated(할당)",
        "tone": "success"
      }
    ]
  }
}
```

![요청 edge와 allocation edge로 만든 resource-allocation graph](/learning/operating-systems/resource-allocation-graph.svg)

예를 들어 다음 순환을 보자.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "state-machine",
  "title": "자원 할당 그래프의 순환 의존 사이클이다",
  "description": "R1 → P1 → R2 → P2 → R1으로 닫힌 사이클이 형성되면 단일 인스턴스 자원 환경에서는 즉시 교착 상태가 된다.",
  "params": {
    "states": [
      {
        "id": "r1",
        "label": "자원 R1",
        "description": "P1에 할당되어 있음",
        "tone": "warning"
      },
      {
        "id": "p1",
        "label": "프로세스 P1",
        "description": "R1을 보유하고 R2를 요청 중",
        "tone": "danger"
      },
      {
        "id": "r2",
        "label": "자원 R2",
        "description": "P2에 할당되어 있음",
        "tone": "warning"
      },
      {
        "id": "p2",
        "label": "프로세스 P2",
        "description": "R2를 보유하고 R1을 요청 중",
        "tone": "danger"
      }
    ],
    "transitions": [
      {
        "from": "r1",
        "to": "p1",
        "trigger": "allocated",
        "detail": "R1이 P1에 할당됨",
        "tone": "primary"
      },
      {
        "from": "p1",
        "to": "r2",
        "trigger": "request",
        "detail": "P1이 R2를 대기함",
        "tone": "danger"
      },
      {
        "from": "r2",
        "to": "p2",
        "trigger": "allocated",
        "detail": "R2가 P2에 할당됨",
        "tone": "primary"
      },
      {
        "from": "p2",
        "to": "r1",
        "trigger": "request",
        "detail": "P2가 R1을 대기해 사이클 완성",
        "tone": "danger"
      }
    ]
  }
}
```

P1은 R1을 보유한 채 R2를 기다리고, P2는 R2를 보유한 채 R1을 기다린다.

### 자원 인스턴스 수에 따라 순환의 의미가 달라진다

R1과 R2가 각각 하나의 인스턴스뿐이라면 위 순환 안의 요청을 대신 만족시킬 다른 자원이 없으므로 교착 상태를 의미한다.

하지만 같은 자원 종류에 여러 인스턴스가 있다면 그래프에 순환이 있다고 해서 항상 교착 상태는 아니다. 다른 사용 가능한 인스턴스로 요청을 만족하거나 어떤 프로세스가 먼저 완료해 자원을 반환할 수 있기 때문이다.

따라서 다중 인스턴스 자원에서는 현재 할당 수량, 사용 가능한 자원, 각 프로세스의 남은 요청까지 함께 봐야 한다.

### 대기 그래프(Wait-for Graph)로 실행 주체 사이 의존만 남길 수도 있다

단일 인스턴스 모델에서는 자원 노드를 접어 `P1이 P2가 가진 자원을 기다린다`를 `P1 → P2`처럼 표현할 수 있다. 이 대기 그래프에서 순환을 찾으면 서로 기다리는 실행 주체 집합을 직접 볼 수 있다.

자원 할당 그래프의 핵심은 **소유자와 대기자의 관계를 그래프로 바꾸어 순환 의존을 눈에 보이게 만들고, 자원 인스턴스 수에 따라 순환의 의미를 정확히 해석하는 것**이다.
