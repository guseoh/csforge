---
kind: concept
contentKey: dsa.core.search-sort.quicksort
topicContentKey: dsa.core.search-sort
slug: quicksort
title: "퀵 정렬(Quicksort)"
summary: "pivot 분할과 최악 편향, 평균 성능을 비교한다."
level: 2
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://algs4.cs.princeton.edu/23quicksort/"
    title: "Algorithms, 4th Edition: Quicksort"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "partition 불변식, pivot choice와 quicksort의 평균·최악 비용을 확인한다."
    displayOrder: 1
---
# 퀵 정렬(Quicksort)

Quicksort는 pivot을 하나 선택하고 partition을 수행해 입력을 pivot 기준의 두 구간으로 나눈 뒤, 각 구간을 다시 정렬한다.

![퀵 정렬 · 분할 완료는 정렬 완료가 아니다](/learning/dsa/quicksort-partition-shape.svg)

피벗의 양쪽 조건만 만족하면 분할이 완료됩니다. 이 그림은 서로 다른 값에서 피벗을 최종 위치에 두는 분할의 가능한 결과이며 특정 구현의 교환 순서를 뜻하지 않습니다.

Partition이 끝났다고 양쪽 내부가 정렬된 것은 아니다. 다만 왼쪽은 pivot보다 작은 쪽, 오른쪽은 큰 쪽이라는 조건이 만들어져 두 구간을 독립된 부분 문제로 볼 수 있다.

분할이 매번 절반에 가깝다면 재귀 깊이가 O(log n)이고 각 level의 partition work가 O(n)이므로 전체 O(n log n)을 기대할 수 있다.

반대로 pivot이 계속 최솟값이나 최댓값이 되어 `0`과 `n-1`로 나뉘면 점화식이 다음처럼 된다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "최악 피벗 선택 시 퀵 정렬의 불균형 분할",
  "description": "피벗이 매번 최솟값이나 최댓값으로 선택되면 구간이 0과 n-1로 나뉘어 재귀 깊이가 n까지 깊어지고 시간 복잡도가 O(n²)로 악화됩니다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "s0",
        "label": "크기 n",
        "detail": "0과 n-1로 분할",
        "tone": "warning"
      },
      {
        "id": "s1",
        "label": "크기 n-1",
        "detail": "0과 n-2로 분할",
        "tone": "warning"
      },
      {
        "id": "s2",
        "label": "크기 n-2",
        "detail": "선형 깊이 누적",
        "tone": "danger"
      },
      {
        "id": "sn",
        "label": "... → 크기 1",
        "badge": "O(n²)",
        "detail": "총 비교 횟수 약 n(n-1)/2",
        "tone": "danger"
      }
    ]
  }
}
```

이 경우 시간은 O(n²), 재귀 깊이도 O(n)까지 커진다. 따라서 quicksort의 성능은 partition 품질에 크게 의존한다.

Randomized pivot이나 다른 선택 전략은 반복적인 편향 분할 가능성을 낮출 수 있지만 최악의 경우 자체가 사라진다고 볼 수는 없다. Duplicate가 많은 입력에서는 3-way partition처럼 equal key를 따로 묶는 방식도 고려할 수 있다.

기본 배열 quicksort는 보조 merge buffer 없이 구현하기 쉽지만 swap 때문에 stable하지 않은 경우가 많다. 평균 성능, 최악의 경우 위험, stability와 추가 공간을 함께 비교해야 한다.
