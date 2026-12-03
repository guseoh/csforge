---
kind: concept
contentKey: dsa.core.search-sort.counting-sort
topicContentKey: dsa.core.search-sort
slug: counting-sort
title: "계수 정렬(Counting Sort)"
summary: "제한된 key 범위의 빈도로 비교를 없애는 조건과 공간을 분석한다."
level: 2
status: PUBLISHED
displayOrder: 100
references:
  - url: "https://algs4.cs.princeton.edu/51radix/"
    title: "Algorithms, 4th Edition: String Sorts"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "키 인덱스 계수법과 LSD·MSD 기수 정렬, 안정적인 자리별 정렬을 확인한다."
    displayOrder: 1
---
# 계수 정렬(Counting Sort)

계수 정렬은 key가 작은 정수 범위에 있다는 정보를 이용해 원소끼리 직접 비교하지 않고 정렬한다. 값 범위가 `0..k-1`이라면 크기 k의 count 배열을 만들고 각 값의 빈도를 센다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "계수 정렬의 입력 배열과 빈도(count) 배열 매핑",
  "description": "값의 범위가 0..2로 작을 때 원소끼리 비교하지 않고 각 값이 등장한 횟수를 count 배열의 해당 인덱스에 누적합니다.",
  "params": {
    "rows": [
      {
        "label": "input 배열",
        "annotation": "원본 입력 5개",
        "cells": [
          {
            "value": "2",
            "sublabel": "idx 0",
            "tone": "primary"
          },
          {
            "value": "0",
            "sublabel": "idx 1",
            "tone": "neutral"
          },
          {
            "value": "2",
            "sublabel": "idx 2",
            "tone": "primary"
          },
          {
            "value": "1",
            "sublabel": "idx 3",
            "tone": "warning"
          },
          {
            "value": "0",
            "sublabel": "idx 4",
            "tone": "neutral"
          }
        ]
      },
      {
        "label": "count 배열",
        "annotation": "인덱스 = 값, 저장값 = 빈도",
        "cells": [
          {
            "value": "2",
            "sublabel": "값 0",
            "tone": "success"
          },
          {
            "value": "1",
            "sublabel": "값 1",
            "tone": "success"
          },
          {
            "value": "2",
            "sublabel": "값 2",
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

단순 정수라면 count를 작은 key부터 읽어 `0,0,1,2,2`를 만들 수 있다. Record를 stable하게 정렬해야 한다면 누적 count를 이용해 각 key가 들어갈 output range를 계산하고 기존 상대 순서를 보존하도록 배치한다.

원소 수를 n, key 범위 크기를 k라 하면 시간은 O(n+k), count storage는 O(k)가 필요하다. 따라서 k가 n에 비해 매우 크거나 key가 sparse하면 이 방식의 장점이 사라질 수 있다.

계수 정렬이 O(n log n) comparison lower bound보다 빠를 수 있는 이유는 comparison만 사용하는 것이 아니라 **key range라는 추가 구조를 직접 이용하기 때문**이다.

음수를 포함한다면 최소값을 기준으로 offset을 두는 등 key를 count 인덱스 범위로 mapping해야 한다. 핵심은 key 범위가 명확하고 충분히 작다는 전제가 실제로 성립하는지 확인하는 것이다.
