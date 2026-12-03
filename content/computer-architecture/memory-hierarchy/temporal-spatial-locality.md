---
kind: concept
contentKey: computer-architecture.core.memory-hierarchy.temporal-spatial-locality
topicContentKey: computer-architecture.core.memory-hierarchy
slug: temporal-spatial-locality
title: "시간적·공간적 지역성(Temporal and Spatial Locality)"
summary: "최근 사용한 데이터와 인접 데이터를 다시 사용할 가능성이 캐시 재사용에 어떤 영향을 주는지 설명한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Locality의 반복 변수 접근과 연속 배열 접근을 비교한다."
---
# 시간적·공간적 지역성(Temporal and Spatial Locality)

캐시가 효과를 내는 이유는 프로그램의 메모리 접근이 완전히 무작위인 경우가 드물기 때문이다. 최근 사용한 값을 다시 사용하거나, 사용한 주소 주변의 데이터를 이어서 읽는 패턴이 자주 나타난다. 이런 성질을 지역성(locality)이라고 한다.

### 시간적 지역성은 같은 데이터를 다시 쓰는 패턴이다

시간적 지역성(temporal locality)은 **최근 사용한 데이터가 가까운 미래에 다시 사용될 가능성이 높다**는 성질이다. 반복문에서 계속 사용하는 변수나 같은 테이블을 여러 번 조회하는 경우가 대표적이다.

최근 사용한 캐시 라인이 교체되지 않고 남아 있다면 다음 접근은 더 아래 메모리 계층까지 내려가지 않고 적중할 수 있다.

### 공간적 지역성은 가까운 주소를 이어서 쓰는 패턴이다

공간적 지역성(spatial locality)은 **어떤 주소를 사용하면 그 주변 주소도 곧 사용할 가능성이 높다**는 성질이다. CPU 캐시가 요청한 바이트 하나가 아니라 주변 바이트를 포함한 캐시 라인 전체를 가져오는 이유다.

예를 들어 연속된 배열을 순서대로 읽으면 첫 원소에서 라인을 가져온 뒤 같은 라인에 포함된 다음 원소들을 재사용할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "공간적 지역성과 인접 원소의 단일 캐시 라인 적재",
  "description": "연속된 배열 원소 A0~A5가 하나의 캐시 라인에 함께 적재되므로, A0 접근 시 불러온 라인에서 A1~A5를 연속 재사용할 수 있다.",
  "params": {
    "rows": [
      {
        "label": "연속 메모리 배열",
        "annotation": "한 번의 라인 적재로 인접 원소 확보",
        "cells": [
          { "value": "A0", "sublabel": "최초 요청", "tone": "primary" },
          { "value": "A1", "sublabel": "함께 적재", "tone": "success" },
          { "value": "A2", "sublabel": "함께 적재", "tone": "success" },
          { "value": "A3", "sublabel": "함께 적재", "tone": "success" },
          { "value": "A4", "sublabel": "함께 적재", "tone": "success" },
          { "value": "A5", "sublabel": "함께 적재", "tone": "success" }
        ],
        "groups": [
          { "label": "하나의 캐시 라인 (Cache Line)", "start": 0, "span": 6, "tone": "success" }
        ]
      }
    ]
  }
}
```

반대로 큰 간격으로 주소를 건너뛰며 접근하면 가져온 라인의 대부분을 사용하지 못할 수 있다.

### 자료구조 이름보다 실제 접근 패턴이 중요하다

`배열은 지역성이 좋다`는 말도 순차 접근 같은 조건이 있을 때 유효하다. 큰 배열을 매우 큰 stride로 건너뛰거나 다시 사용하기 전에 캐시에서 밀려나면 재사용 효과가 작아진다.

결국 지역성은 자료구조 이름 자체보다 **어떤 주소를 어떤 순서와 간격으로 반복해서 접근하는가**에 달려 있다. 다음 Concept에서는 이 지역성을 활용하는 실제 이동 단위인 캐시 라인을 본다.
