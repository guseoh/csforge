---
kind: concept
contentKey: computer-architecture.core.cache-organization.set-associative-cache
topicContentKey: computer-architecture.core.cache-organization
slug: set-associative-cache
title: "집합 연관 캐시(Set-Associative Cache)"
summary: "하나의 세트 안에 여러 way를 두어 충돌 미스를 줄이는 대신 태그 비교와 교체 비용이 커지는 구조를 설명한다."
level: 2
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
    relationNote: "Set-Associative Cache의 set 선택과 way 비교를 확인한다."
---
# 집합 연관 캐시(Set-Associative Cache)

집합 연관 캐시는 캐시 라인을 여러 세트로 나누고, 각 세트 안에 여러 개의 way를 둔다. 주소의 인덱스는 세트 하나를 선택하지만 요청한 메모리 블록은 그 세트 안의 어느 way에도 들어갈 수 있다.

예를 들어 4-way 캐시라면 하나의 세트에 최대 네 라인을 둘 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "4-Way 집합 연관 캐시의 세트 선택과 태그 비교",
  "description": "주소의 세트 인덱스로 하나의 세트를 선택한 뒤, 그 세트 안의 4개 way 태그를 병렬 비교해 적중 여부를 판단한다.",
  "params": {
    "layers": [
      {
        "id": "addr",
        "title": "주소 분해",
        "tone": "primary",
        "nodes": [
          { "id": "setidx", "label": "세트 인덱스(Set Index)", "detail": "조회할 캐시 세트 하나를 선택한다.", "tone": "primary" }
        ]
      },
      {
        "id": "ways",
        "title": "선택된 세트의 4개 Way",
        "subtitle": "세트 내 모든 way의 태그와 valid 비트를 비교한다",
        "tone": "neutral",
        "nodes": [
          { "id": "w0", "label": "Way 0", "badge": "태그 비교" },
          { "id": "w1", "label": "Way 1", "badge": "태그 비교" },
          { "id": "w2", "label": "Way 2", "badge": "태그 비교" },
          { "id": "w3", "label": "Way 3", "badge": "태그 비교" }
        ]
      },
      {
        "id": "res",
        "title": "적중 판정",
        "tone": "success",
        "nodes": [
          { "id": "mux", "label": "일치 Way 선택 또는 미스", "detail": "태그와 valid가 일치하는 way 데이터를 반환하거나 교체 정책을 실행한다.", "tone": "success" }
        ]
      }
    ],
    "flows": [
      { "from": "setidx", "to": "ways", "label": "세트 선택", "tone": "primary" },
      { "from": "ways", "to": "mux", "label": "4개 태그 비교 결과", "tone": "success" }
    ]
  }
}
```

### 직접 사상보다 충돌을 줄일 수 있다

직접 사상 캐시에서는 같은 인덱스를 가진 두 블록이 라인 하나를 번갈아 차지한다. 4-way 캐시라면 같은 세트에 네 블록까지 함께 머물 수 있으므로 이런 충돌을 줄일 수 있다.

하지만 세트 안의 모든 way가 차 있고 새로운 블록을 넣어야 한다면 어느 way를 내보낼지 결정해야 한다. 그래서 연관도(associativity)가 1보다 큰 캐시에는 교체 정책이 필요하다.

### Way가 많을수록 공짜로 좋아지는 것은 아니다

Way 수가 늘면 충돌 미스는 줄어들 수 있지만 조회할 때 비교해야 할 태그 수와 선택 회로가 늘어날 수 있다. 태그와 valid 상태가 일치하는 way에서 데이터를 선택한다. 실제 조회 회로는 구현마다 다르다. 교체 상태도 더 복잡해질 수 있다.

따라서 연관도는 충돌 미스와 적중 경로 비용 사이의 절충이다. 높은 연관도가 compulsory miss나 capacity miss까지 없애는 것은 아니다.

앞의 직접 사상 Concept에 제시한 총 4라인 비교에서 블록 0과 4는 두 구조 모두 set 0에 매핑됩니다. 2-way에서는 두 블록이 동시에 남아 세 번째와 네 번째 접근이 적중할 수 있습니다. 단, 처음에는 비어 있고 다른 접근으로 교체되지 않는 조건입니다.

직접 사상, 집합 연관, 완전 연관 캐시는 결국 **메모리 블록을 캐시의 몇 개 위치 중 어디에 둘 수 있는가**라는 배치 자유도의 차이다.
