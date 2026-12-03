---
kind: concept
contentKey: dsa.core.complexity.time-space-tradeoff
topicContentKey: dsa.core.complexity
slug: time-space-tradeoff
title: "시간·공간 절충(Time-Space Trade-off)"
summary: "추가 메모리를 사용해 반복 계산이나 탐색 시간을 줄이는 선택과 그 반대 방향의 비용을 분석한다."
level: 1
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://algs4.cs.princeton.edu/14analysis/"
    title: "Algorithms, 4th Edition: Analysis of Algorithms"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "입력 크기와 기본 연산을 정하고 점근 시간·공간 및 분할 상환 비용을 분석한다."
    displayOrder: 1
---
# 시간·공간 절충(Time-Space Trade-off)

알고리즘은 실행 시간을 줄이기 위해 추가 메모리를 사용할 수도 있고, 메모리를 아끼는 대신 같은 계산이나 탐색을 반복할 수도 있다. 이런 선택을 time-space 상충 관계라고 한다.

예를 들어 배열에서 값의 존재 여부를 여러 번 검사해야 한다면 매번 선형 탐색을 수행하는 대신 값을 hash set에 미리 저장할 수 있다. 전처리와 추가 공간을 지불하지만 이후 조회 비용을 크게 줄일 수 있다. Prefix sum도 원본 배열 외에 누적합을 저장하는 대신 반복 구간합 질의를 빠르게 답하는 같은 유형의 선택이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "시간-공간 트레이드오프 비교",
  "description": "중간 결과나 보조 인덱스를 저장하지 않으면 메모리를 아끼지만 반복 계산이 생기고, 추가 상태를 저장하면 메모리를 더 쓰는 대신 이후 질의 비용을 줄일 수 있습니다.",
  "params": {
    "columns": [
      {
        "title": "추가 저장 없음",
        "badge": "공간 절약",
        "tone": "neutral",
        "items": [
          {
            "label": "메모리 사용",
            "value": "적음",
            "tone": "success"
          },
          {
            "label": "연산 비용",
            "value": "반복 계산·선형 탐색 발생 가능",
            "tone": "warning"
          }
        ]
      },
      {
        "title": "추가 상태 저장",
        "badge": "시간 절약",
        "tone": "primary",
        "items": [
          {
            "label": "메모리 사용",
            "value": "증가 (HashSet, Prefix Sum 등)",
            "tone": "warning"
          },
          {
            "label": "연산 비용",
            "value": "이후 조회·구간 계산 비용 감소",
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

반대로 모든 중간 결과를 저장하는 것이 항상 좋은 것은 아니다. 입력 크기가 크거나 저장한 상태의 수명이 짧다면 추가 공간이 이득보다 클 수 있다. 어떤 정보를 저장해야 하는지, 그 정보가 이후 몇 번 재사용되는지와 메모리 limit을 함께 봐야 한다.

핵심은 **시간 복잡도 하나만 최소화하는 것이 아니라 주어진 입력 크기와 메모리 제한 아래에서 전체 비용을 선택하는 것**이다.
