---
kind: concept
contentKey: computer-architecture.core.memory-hierarchy.latency-vs-bandwidth
topicContentKey: computer-architecture.core.memory-hierarchy
slug: latency-vs-bandwidth
title: "지연 시간과 대역폭(Latency versus Bandwidth)"
summary: "한 번의 접근이 끝나는 시간과 단위 시간당 전송할 수 있는 양을 구분한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://www.cs.cornell.edu/courses/cs5220/2024fa/slides/03-single-core.html"
    title: "Cornell CS 5220 Fall 2024: Single Core Architecture"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Memory Matters의 지연 시간·대역폭·지역성과 캐시 구조를 학습한다."
    displayOrder: 1
    relationNote: "Act 2: Memory Matters의 Basic Problem과 How Caches Help를 확인한다. 슬라이드는 방향키로 이동한다."
---
# 지연 시간과 대역폭(Latency versus Bandwidth)

메모리가 `빠르다`는 말에는 서로 다른 두 질문이 섞일 수 있다. **지연 시간(latency)** 은 하나의 요청이 결과를 얻기까지 걸리는 시간이고, **대역폭(bandwidth)** 은 일정 시간 동안 얼마나 많은 데이터를 옮길 수 있는지를 뜻한다.

높은 대역폭을 가진 메모리 시스템도 무작위 load 하나의 결과를 받기까지는 오래 걸릴 수 있다. 반대로 한 번의 접근 지연 시간이 짧더라도 동시에 많은 데이터를 계속 보내는 능력은 제한될 수 있다.

### 작은 무작위 접근은 지연 시간에 민감하다

다음 주소가 앞선 load 결과에 의존하는 포인터 추적을 생각해 보자. 한 요청이 끝나야 다음 요청 주소를 알 수 있으므로 여러 메모리 접근을 동시에 겹치기 어렵다. 이런 작업 부하에서는 각 접근의 지연 시간이 직접적인 병목이 되기 쉽다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "포인터 추적에서 의존성으로 직렬화되는 메모리 지연",
  "description": "앞선 load의 결과가 돌아와야 다음 접근 주소를 알 수 있으므로 요청을 겹치지 못하고 각 접근의 지연 시간이 그대로 누적된다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "la", "label": "load A 발행", "badge": "대기 (Latency)", "detail": "A를 읽어 다음 포인터 주소 B를 얻기까지 기다린다.", "tone": "warning" },
      { "id": "lb", "label": "address B 확보 → load B", "badge": "대기 (Latency)", "detail": "A 완료 후에야 B를 요청할 수 있어 대역폭 병렬화가 어렵다.", "tone": "danger" },
      { "id": "lc", "label": "address C 확보", "detail": "앞선 지연 시간이 모두 직렬로 누적된 뒤에야 다음 주소를 얻는다.", "tone": "danger" }
    ]
  }
}
```

### 독립적인 요청이 많으면 대역폭을 활용할 수 있다

서로 독립적인 메모리 요청을 여러 개 동시에 진행할 수 있다면 각 요청의 대기 시간을 겹칠 수 있다. 한 요청의 지연 시간 자체가 사라지는 것은 아니지만 메모리 시스템 전체는 더 높은 처리량을 낼 수 있다.

큰 순차 전송도 초기 접근 비용을 지불한 뒤 연속된 데이터를 많이 이동하므로 지속 가능한 대역폭이 중요해진다.

### 둘은 서로 영향을 주기도 한다

많은 코어나 장치가 동시에 메모리를 사용해 대역폭 한계에 가까워지면 요청이 대기열에 쌓이고 개별 접근 지연 시간도 증가할 수 있다. 그래서 지연 시간과 대역폭은 같은 지표는 아니지만 완전히 독립적이지도 않다.

메모리 성능을 판단할 때는 접근 패턴, 전송 크기, 의존성과 동시성을 함께 봐야 한다. `최대 대역폭이 높다`는 사양 하나만으로 모든 작업 부하가 빨라진다고 결론내릴 수 없다.
