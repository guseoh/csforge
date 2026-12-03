---
kind: concept
contentKey: computer-architecture.core.cache-organization.fully-associative-cache
topicContentKey: computer-architecture.core.cache-organization
slug: fully-associative-cache
title: "완전 연관 캐시(Fully-Associative Cache)"
summary: "메모리 블록을 어느 라인에도 배치할 수 있게 해 충돌을 줄이는 대신 전체 태그 검색과 교체 비용이 커지는 구조를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Fully Associative Cache의 전체 tag 비교와 하드웨어 비용을 확인한다."
---
# 완전 연관 캐시(Fully-Associative Cache)

완전 연관 캐시에서는 메모리 블록이 캐시의 어느 라인에도 들어갈 수 있다. 특정 인덱스가 배치를 제한하지 않으므로 전체 캐시를 하나의 세트로 보고 모든 라인을 후보로 생각할 수 있다.

이 자유도 덕분에 직접 사상 캐시처럼 특정 인덱스 하나를 두고 블록이 반복해서 서로 밀어내는 충돌 미스를 줄일 수 있다.

### 배치가 자유로운 만큼 조회가 복잡하다

요청한 블록이 어느 라인에 있는지 모르기 때문에 적중 여부를 확인하려면 캐시에 있는 여러 태그와 요청 태그를 비교해야 한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "완전 연관 캐시의 전체 라인 태그 병렬 비교",
  "description": "인덱스 제약이 없으므로 요청된 태그를 캐시 내 모든 라인의 태그와 동시에 비교해 적중 여부를 판별한다.",
  "params": {
    "layers": [
      {
        "id": "req",
        "title": "조회 요청",
        "tone": "primary",
        "nodes": [
          { "id": "rtag", "label": "요청 태그(Requested Tag)", "detail": "모든 캐시 라인 비교기로 동시에 전달된다.", "tone": "primary" }
        ]
      },
      {
        "id": "lines",
        "title": "전체 캐시 라인 태그 비교",
        "subtitle": "인덱스 없이 모든 라인이 후보가 된다",
        "tone": "neutral",
        "nodes": [
          { "id": "l0", "label": "Line 0 태그 비교", "badge": "병렬 비교" },
          { "id": "l1", "label": "Line 1 태그 비교", "badge": "병렬 비교" },
          { "id": "l2", "label": "Line 2 태그 비교", "badge": "병렬 비교" },
          { "id": "ln", "label": "Line N 태그 비교", "badge": "병렬 비교" }
        ]
      }
    ],
    "flows": [
      { "from": "rtag", "to": "l0", "tone": "primary" },
      { "from": "rtag", "to": "l1", "tone": "primary" },
      { "from": "rtag", "to": "l2", "tone": "primary" },
      { "from": "rtag", "to": "ln", "tone": "primary" }
    ]
  }
}
```

캐시가 커질수록 이런 비교와 선택 회로의 면적·전력·타이밍 비용도 커진다. 미스가 발생하고 빈 라인이 없다면 캐시 전체 후보 중 어느 라인을 내보낼지도 결정해야 한다.

### 충돌 미스를 줄여도 모든 미스가 사라지는 것은 아니다

처음 접근하는 블록에서 발생하는 compulsory miss는 그대로 존재한다. 작업 집합 자체가 캐시 용량보다 크다면 capacity miss도 발생한다.

즉 완전 연관 구조는 배치 제약을 크게 줄이는 방법이지 `미스가 없는 캐시`가 아니다.

정리하면 배치 자유도는 다음 순서로 커진다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "캐시 매핑 방식별 배치 자유도와 하드웨어 복잡도 비교",
  "description": "직접 사상에서 집합 연관, 완전 연관으로 갈수록 배치 자유도가 커져 충돌 미스가 줄지만 조회·교체 회로 비용은 증가한다.",
  "params": {
    "columns": [
      {
        "title": "직접 사상 (Direct-Mapped)",
        "badge": "배치 자유도 최소",
        "tone": "neutral",
        "items": [
          { "label": "후보 위치", "value": "인덱스가 가리키는 라인 1개" },
          { "label": "충돌 미스", "value": "높음 (같은 인덱스 집중 시 취약)", "tone": "warning" },
          { "label": "조회 복잡도", "value": "가장 단순 (태그 1회 비교)", "tone": "success" }
        ]
      },
      {
        "title": "집합 연관 (Set-Associative)",
        "badge": "균형 절충",
        "tone": "primary",
        "items": [
          { "label": "후보 위치", "value": "선택된 세트 내 N개 way" },
          { "label": "충돌 미스", "value": "중간 (연관도만큼 충돌 완화)", "tone": "primary" },
          { "label": "조회 복잡도", "value": "세트 내 way 수만큼 비교 및 교체 정책 필요" }
        ]
      },
      {
        "title": "완전 연관 (Fully-Associative)",
        "badge": "배치 자유도 최대",
        "tone": "warning",
        "items": [
          { "label": "후보 위치", "value": "캐시 전체 라인 어디든 배치 가능" },
          { "label": "충돌 미스", "value": "최소 (인덱스 충돌 제거)", "tone": "success" },
          { "label": "조회 복잡도", "value": "가장 높음 (전체 태그 병렬 비교)", "tone": "danger" }
        ]
      }
    ]
  }
}
```

반대로 조회와 교체 하드웨어의 복잡도도 일반적으로 커진다. 그래서 실제 캐시는 크기와 지연 시간 목표에 맞춰 적절한 연관도를 선택한다.
