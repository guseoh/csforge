---
kind: concept
contentKey: dsa.core.search-sort.radix-sort
topicContentKey: dsa.core.search-sort
slug: radix-sort
title: "기수 정렬(Radix Sort)"
summary: "자리별 stable pass가 전체 순서를 만드는 전제를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 110
references:
  - url: "https://algs4.cs.princeton.edu/51radix/"
    title: "Algorithms, 4th Edition: String Sorts"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "키 인덱스 계수법과 LSD·MSD 기수 정렬, 안정적인 자리별 정렬을 확인한다."
    displayOrder: 1
  - url: "https://www.unicode.org/reports/tr10/"
    title: "Unicode Technical Standard #10: Unicode Collation Algorithm"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Unicode 문자열의 collation order, canonical equivalence와 locale별 tailoring을 확인한다."
    displayOrder: 2
    relationNote: "locale-aware string order와 raw byte 순서를 구분하는 근거다."
---
# 기수 정렬(Radix Sort)

기수 정렬은 key 전체를 서로 비교하지 않고, integer나 fixed-format string처럼 여러 digit으로 분해 가능한 key를 자리별로 처리한다. LSD 방식은 가장 낮은 자리부터 높은 자리 순으로 여러 번 정렬한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "LSD 기수 정렬의 자릿수별 안정 정렬 단계",
  "description": "키 전체를 비교하지 않고 가장 낮은 일의 자리부터 십의 자리, 백의 자리 순으로 안정 정렬을 반복해 최종 정렬을 완성합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "init",
        "label": "초기 입력",
        "detail": "170, 045, 075, 090, 002, 024",
        "tone": "neutral"
      },
      {
        "id": "d1",
        "label": "1단계: 일의 자리 기준 안정 정렬",
        "detail": "170, 090, 002, 024, 045, 075",
        "tone": "primary"
      },
      {
        "id": "d10",
        "label": "2단계: 십의 자리 기준 안정 정렬",
        "detail": "002, 024, 045, 170, 075, 090",
        "tone": "primary"
      },
      {
        "id": "d100",
        "label": "3단계: 백의 자리 기준 안정 정렬",
        "detail": "002, 024, 045, 075, 090, 170 (정렬 완료)",
        "tone": "success"
      }
    ]
  }
}
```

LSD 기수 정렬에서 중요한 불변식은 **k번째 pass가 끝나면 낮은 k자리까지의 순서가 올바르다**는 것이다. 다음 자리로 넘어갈 때 같은 digit을 가진 원소들의 기존 순서를 보존해야 이전 pass의 결과가 유지되므로, 각 pass는 stable해야 한다.

원소 수를 n, digit 수를 d, radix 크기를 r이라 하면 counting-style pass를 사용할 때 대략 O(d(n+r))의 비용이 든다. Digit 수가 고정되고 radix가 적절하면 비교 정렬보다 유리할 수 있지만, key 길이나 radix가 크면 pass 수와 auxiliary storage가 커진다.

기수 정렬 역시 comparison lower bound를 깨뜨리는 것이 아니라 **digit representation이라는 추가 구조를 사용해 comparison-only model 밖에서 동작하는 것**이다.

Signed integer나 variable-length string에서는 digit의 순서와 종료 규칙을 명확히 정해야 한다. 어떤 representation을 어떤 lexicographic 또는 numeric order로 정렬하려는지 먼저 고정해야 정확성을 설명할 수 있다.
