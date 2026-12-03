---
kind: concept
contentKey: operating-systems.core.virtual-memory.locality-working-set
topicContentKey: operating-systems.core.virtual-memory
slug: locality-working-set
title: "지역성과 작업 집합(Locality and Working Set)"
summary: "최근 반복해서 사용하는 페이지 집합이 필요한 상주 프레임 수와 페이지 폴트 비율을 좌우하는 이유를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf"
    title: "Beyond Physical Memory: Policies"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "replacement policy와 locality가 hit/miss 및 working-set 유지에 미치는 영향을 확인한다."
    displayOrder: 1
---
# 지역성과 작업 집합(Locality and Working Set)

프로그램은 전체 주소 공간을 항상 균등하게 사용하지 않는다. 반복문에서 같은 코드와 데이터를 다시 사용하거나 인접한 메모리를 연속해서 접근하는 것처럼, 일정 시간 동안 특정 페이지 집합에 접근이 집중되는 경우가 많다. 이를 지역성(locality) 관점에서 볼 수 있다.

작업 집합(working set)은 **현재 실행 구간에서 활발하게 사용되는 페이지 집합**으로 생각할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "최근 페이지 참조 열에서 형성되는 활성 작업 집합(Working Set)이다",
  "description": "최근 참조 순서 1, 2, 3, 2, 1, 3이 소수의 페이지에 집중되므로 현재 활성 작업 집합은 {1, 2, 3}으로 수렴한다.",
  "params": {
    "rows": [
      {
        "label": "최근 참조 순서",
        "annotation": "active working set ≈ {1, 2, 3}",
        "cells": [
          {
            "value": "P1",
            "sublabel": "t1",
            "span": 1,
            "tone": "primary"
          },
          {
            "value": "P2",
            "sublabel": "t2",
            "span": 1,
            "tone": "success"
          },
          {
            "value": "P3",
            "sublabel": "t3",
            "span": 1,
            "tone": "warning"
          },
          {
            "value": "P2",
            "sublabel": "t4",
            "span": 1,
            "tone": "success"
          },
          {
            "value": "P1",
            "sublabel": "t5",
            "span": 1,
            "tone": "primary"
          },
          {
            "value": "P3",
            "sublabel": "t6",
            "span": 1,
            "tone": "warning"
          }
        ],
        "groups": [
          {
            "label": "활성 작업 집합 {1, 2, 3}",
            "start": 0,
            "span": 6,
            "tone": "primary"
          }
        ]
      }
    ]
  }
}
```

세 페이지를 모두 메모리에 유지할 프레임이 있다면 초기 준비가 끝난 뒤에는 같은 페이지를 반복 사용하면서 페이지 폴트가 크게 줄 수 있다.

### 프로그램 단계가 바뀌면 작업 집합도 바뀐다

초기화 단계와 실제 계산 단계가 서로 다른 데이터를 사용한다면 활발하게 쓰는 페이지 집합도 달라진다. 따라서 작업 집합은 프로세스 전체 생명주기에 고정된 하나의 숫자라기보다 **시간에 따라 변하는 현재의 메모리 수요**다.

### 상주 프레임이 부족하면 필요한 페이지끼리 서로 밀어낸다

현재 작업 집합이 5페이지인데 실질적으로 사용할 수 있는 프레임이 3개뿐이라면 페이지 교체가 일어날 때마다 아직 필요한 페이지를 내보낼 가능성이 높다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "작업 집합보다 상주 프레임이 부족할 때 발생하는 반복 페이지 폴트이다",
  "description": "활성 작업 집합은 5개({1, 2, 3, 4, 5})인데 가용 프레임이 3개뿐이면 새 활성 페이지를 적재할 때마다 다른 활성 페이지가 밀려나 폴트가 반복된다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "short",
        "label": "작업 집합 5개 vs 가용 프레임 3개",
        "badge": "프레임 부족",
        "detail": "working set {1, 2, 3, 4, 5}를 3개 프레임에 모두 담을 수 없다.",
        "tone": "warning"
      },
      {
        "id": "load",
        "label": "활성 페이지 적재 시도",
        "detail": "현재 실행에 필요한 페이지를 메모리에 올린다.",
        "tone": "primary"
      },
      {
        "id": "evict",
        "label": "다른 활성 페이지 축출(eviction)",
        "detail": "빈 프레임이 없어 곧 다시 쓸 페이지를 내보낸다.",
        "tone": "danger"
      },
      {
        "id": "again",
        "label": "곧 다시 필요 → 페이지 폴트 반복",
        "detail": "축출된 페이지에 즉시 재접근하면서 폴트 악순환이 이어진다.",
        "tone": "danger"
      }
    ]
  }
}
```

지역성과 작업 집합의 핵심은 **최근 반복해서 사용하는 페이지 집합을 메모리에 유지할 수 있는지가 페이지 폴트 비율을 크게 좌우하며, 작업 집합 크기와 사용 가능한 메모리의 관계가 페이지 교체 정책보다 더 근본적인 제약이 될 수 있다는 점**이다.