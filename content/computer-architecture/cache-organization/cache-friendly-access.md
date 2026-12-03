---
kind: concept
contentKey: computer-architecture.core.cache-organization.cache-friendly-access
topicContentKey: computer-architecture.core.cache-organization
slug: cache-friendly-access
title: "캐시 친화적 접근(Cache-Friendly Access)"
summary: "배열 접근 순서와 작업 집합이 캐시 라인 재사용에 어떤 영향을 주는지 판단한다."
level: 2
status: PUBLISHED
displayOrder: 80
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Locality의 배열 순회와 temporal/spatial locality를 확인한다."
---
# 캐시 친화적 접근(Cache-Friendly Access)

자료구조의 이름만으로 캐시 효율이 결정되지는 않는다. 중요한 것은 실제 메모리 주소를 **어떤 순서와 간격으로 접근하는가**다.

연속된 배열을 순서대로 읽으면 한 캐시 라인을 가져온 뒤 그 안의 인접 원소를 여러 번 사용할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "순차 접근에서의 동일 캐시 라인 재사용",
  "description": "배열 원소 [0]~[5]를 순서대로 읽으면 처음 가져온 하나의 캐시 라인 안에서 인접 원소를 연속 적중으로 재사용한다.",
  "params": {
    "rows": [
      {
        "label": "순차 접근",
        "annotation": "같은 캐시 라인 재사용",
        "cells": [
          { "value": "[0]", "sublabel": "미스 후 적재", "tone": "warning" },
          { "value": "[1]", "sublabel": "라인 적중", "tone": "success" },
          { "value": "[2]", "sublabel": "라인 적중", "tone": "success" },
          { "value": "[3]", "sublabel": "라인 적중", "tone": "success" },
          { "value": "[4]", "sublabel": "라인 적중", "tone": "success" },
          { "value": "[5]", "sublabel": "라인 적중", "tone": "success" }
        ],
        "groups": [
          { "label": "동일 캐시 라인 재사용 구간", "start": 0, "span": 6, "tone": "success" }
        ]
      }
    ]
  }
}
```

반대로 큰 간격(stride)으로 건너뛰면 매 접근이 다른 캐시 라인을 요구해 가져온 데이터 대부분을 사용하지 못할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "큰 간격(Stride) 접근에서의 반복 캐시 라인 적재",
  "description": "16원소 간격으로 건너뛰며 읽으면 매 접근마다 새 캐시 라인을 불러와야 하고 가져온 인접 원소 대부분을 활용하지 못한다.",
  "params": {
    "rows": [
      {
        "label": "큰 Stride 접근",
        "annotation": "매 접근마다 새 라인 요청",
        "cells": [
          { "value": "[0]", "sublabel": "새 라인 0", "tone": "danger" },
          { "value": "...", "sublabel": "미사용" },
          { "value": "[16]", "sublabel": "새 라인 1", "tone": "danger" },
          { "value": "...", "sublabel": "미사용" },
          { "value": "[32]", "sublabel": "새 라인 2", "tone": "danger" },
          { "value": "...", "sublabel": "미사용" },
          { "value": "[48]", "sublabel": "새 라인 3", "tone": "danger" }
        ]
      }
    ]
  }
}
```

### 작업 집합을 작게 유지하면 재사용 기회가 커진다

큰 2차원 배열이나 행렬 연산에서는 전체 데이터를 한 번씩 넓게 훑는 것보다 작은 블록을 반복해서 처리하는 방식이 캐시에 더 잘 맞을 수 있다. 이런 기법을 타일링(tiling) 또는 블로킹(blocking)이라고 한다.

핵심은 필요한 데이터가 다시 사용되기 전에 캐시에서 교체되지 않도록 작업 집합을 줄이는 것이다.

### `배열이면 빠르다`가 아니라 접근 패턴을 본다

배열도 접근 순서가 나쁘면 지역성을 활용하지 못한다. 반대로 포인터 기반 구조라도 작은 작업 집합을 반복해서 접근한다면 시간적 지역성을 얻을 수 있다.

또한 캐시 친화적인 배치를 위해 padding이나 별도 구조를 추가하면 메모리 사용량이 커질 수 있다. 따라서 최적화는 항상 실제 작업 부하와 캐시 미스 변화를 확인해 판단해야 한다.

이 Concept의 핵심은 특정 자료구조를 암기하는 것이 아니라 **캐시 라인을 가져온 뒤 그 데이터를 교체되기 전에 얼마나 재사용하는가**를 생각하는 것이다.

![각 칸은 16개 원소를 포함한 캐시 라인입니다.](/learning/computer-architecture/cache-locality.svg)

*각 칸은 16개 원소를 포함한 캐시 라인입니다.*
