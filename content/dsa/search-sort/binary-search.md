---
kind: concept
contentKey: dsa.core.search-sort.binary-search
topicContentKey: dsa.core.search-sort
slug: binary-search
title: "이진 탐색(Binary Search)"
summary: "정렬된 구간을 반으로 줄이는 탐색 상태를 설명한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://algs4.cs.princeton.edu/31elementary/"
    title: "Algorithms, 4th Edition: Elementary Symbol Tables"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "순차 탐색과 정렬 배열의 이진 탐색 전제·비용 및 순서 기반 연산을 비교한다."
    displayOrder: 1
---
# 이진 탐색(Binary Search)

이진 탐색은 **정렬되어 있다는 전제**를 이용해 한 번의 비교로 후보 구간의 절반을 버리는 탐색이다. Mid 값이 대상보다 작다면 그보다 왼쪽 값도 대상이 될 수 없고, 더 크다면 오른쪽 값을 버릴 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "이진 탐색에서 중앙값 비교 후 구간 절반 제거",
  "description": "정렬된 배열에서 mid=18이 target=23보다 작으므로 왼쪽 절반(3, 7, 11, 18)을 한 번에 제외하고 오른쪽 구간(23, 31, 42)만 남깁니다.",
  "params": {
    "rows": [
      {
        "label": "정렬 배열 (target=23)",
        "annotation": "mid=18 비교 → 오른쪽 구간 유지",
        "cells": [
          {
            "value": "3",
            "sublabel": "제외",
            "tone": "neutral"
          },
          {
            "value": "7",
            "sublabel": "제외",
            "tone": "neutral"
          },
          {
            "value": "11",
            "sublabel": "제외",
            "tone": "neutral"
          },
          {
            "value": "18",
            "sublabel": "mid",
            "tone": "warning"
          },
          {
            "value": "23",
            "sublabel": "후보",
            "tone": "success"
          },
          {
            "value": "31",
            "sublabel": "후보",
            "tone": "primary"
          },
          {
            "value": "42",
            "sublabel": "후보",
            "tone": "primary"
          }
        ],
        "groups": [
          {
            "label": "제외된 왼쪽 절반",
            "start": 0,
            "span": 4,
            "tone": "neutral"
          },
          {
            "label": "남은 오른쪽 구간",
            "start": 4,
            "span": 3,
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

핵심 불변식은 대상이 존재한다면 현재 search 구간 안에 남아 있다는 것이다. Inclusive `[left, right]` 또는 half-open `[left, right)` 중 어떤 표현을 쓰든, 비교 뒤에도 이 조건이 유지되도록 경계를 갱신해야 한다.

매 반복에서 후보 구간의 크기가 줄어들기 때문에 탐색 단계 수는 O(log n)이다. 반대로 `left`나 `right`를 잘못 갱신해 같은 mid를 다시 포함하면 구간이 줄지 않아 infinite loop가 생길 수 있다.

중복 값이 있을 때 임의의 일치 위치를 찾는 것과 첫 위치나 마지막 위치를 찾는 것은 다른 contract다. 후자의 경우에는 equality에서 즉시 종료하지 않고 boundary search 불변식을 사용해야 한다.

이진 탐색의 빠른 탐색은 ordering 불변식이 유효하다는 전제 위에 있다. 정렬되지 않은 입력에 그대로 적용하면 일부 후보를 잘못 버리므로 정확성 자체가 깨진다.
