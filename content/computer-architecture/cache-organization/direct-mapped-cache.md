---
kind: concept
contentKey: computer-architecture.core.cache-organization.direct-mapped-cache
topicContentKey: computer-architecture.core.cache-organization
slug: direct-mapped-cache
title: "직접 사상 캐시(Direct-Mapped Cache)"
summary: "각 메모리 블록이 캐시의 한 위치로만 매핑될 때 조회가 단순해지는 대신 충돌 미스가 생기는 이유를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Direct-Mapped Cache의 주소 매핑·충돌을 확인한다."
---
# 직접 사상 캐시(Direct-Mapped Cache)

직접 사상 캐시에서는 각 메모리 블록이 캐시의 **정해진 라인 하나에만** 들어갈 수 있다. 주소의 인덱스가 확인할 라인을 바로 선택하고, 그 라인의 valid 상태와 저장된 태그를 함께 확인한다. 태그가 일치하더라도 유효하지 않은 라인은 적중이 아니다.

후보가 하나뿐이므로 조회 구조가 단순하다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "직접 사상 캐시의 단일 라인 조회 흐름",
  "description": "메모리 블록 주소에서 인덱스를 계산해 캐시 라인 하나를 바로 고른 뒤, valid 비트와 태그 일치 여부로 적중과 미스를 판정한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "block", "label": "메모리 블록 주소", "detail": "요청 주소에서 인덱스와 태그 비트를 분리한다.", "tone": "neutral" },
      { "id": "index", "label": "인덱스 계산", "detail": "주소 인덱스가 캐시의 유일한 후보 위치를 지정한다.", "tone": "primary" },
      { "id": "line", "label": "단일 캐시 라인 선택", "detail": "선택된 라인의 valid 상태와 저장된 태그를 확인한다.", "tone": "primary",
        "branches": [
          { "label": "캐시 적중 (Hit)", "condition": "valid=1 및 태그 일치", "detail": "해당 라인의 데이터를 즉시 반환한다.", "tone": "success" },
          { "label": "캐시 미스 (Miss)", "condition": "무효 또는 태그 불일치", "detail": "하위 계층에서 블록을 가져와 이 라인에 적재한다.", "tone": "danger" }
        ]
      }
    ]
  }
}
```

### 단순한 대신 충돌에 취약하다

서로 다른 메모리 블록이 같은 인덱스로 매핑될 수 있다. 예를 들어 A와 B가 같은 라인을 사용해야 하고 프로그램이 다음처럼 반복 접근한다고 하자.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "동일 인덱스 매핑 블록 A·B의 반복 충돌 미스",
  "description": "같은 캐시 라인으로 매핑되는 A와 B를 번갈아 접근하면 다른 라인이 비어 있어도 서로를 계속 밀어내며 미스가 반복된다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "a1", "label": "A 접근 (미스)", "badge": "라인 적재: A", "detail": "빈 라인에 블록 A를 적재한다.", "tone": "warning" },
      { "id": "b1", "label": "B 접근 (충돌 미스)", "badge": "A 교체 → B", "detail": "같은 인덱스에 B를 적재하면서 A가 밀려난다.", "tone": "danger" },
      { "id": "a2", "label": "A 재접근 (충돌 미스)", "badge": "B 교체 → A", "detail": "방금 밀려난 A를 다시 불러오며 B를 교체한다.", "tone": "danger" },
      { "id": "b2", "label": "B 재접근 (반복)", "badge": "A 교체 → B", "detail": "다른 빈 라인을 쓰지 못하고 충돌이 계속된다.", "tone": "danger" }
    ]
  }
}
```

처음 두 블록이 모두 없는 상태에서 A를 적재한 뒤 B를 적재하면 A가 밀려난다. 이후 A와 B를 번갈아 적재할 때마다 이전 블록이 교체된다. 캐시의 다른 라인이 비어 있어도 두 블록은 그 위치밖에 사용할 수 없기 때문에 계속 미스가 날 수 있다. 이것이 충돌 미스(conflict miss)다.

### 전체 용량만으로 적중 여부를 판단할 수 없다

작업 집합의 크기가 캐시 용량보다 작더라도 주소들이 같은 인덱스에 몰리면 실제 적중률은 낮아질 수 있다. 직접 사상 구조에서는 **어느 주소가 어느 라인으로 매핑되는가**가 중요하다.

이 충돌을 줄이기 위해 다음 Concept의 집합 연관 캐시는 하나의 인덱스에 여러 후보 라인을 둔다. 대신 조회와 교체 구조는 더 복잡해진다.

![초기 빈 캐시에서 같은 주소 블록을 반복 접근할 때 배치 자유도가 만드는 차이입니다.](/learning/computer-architecture/cache-mapping.svg)

*초기 빈 캐시에서 같은 주소 블록을 반복 접근할 때 배치 자유도가 만드는 차이입니다.*
