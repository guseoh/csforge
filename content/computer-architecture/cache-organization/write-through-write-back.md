---
kind: concept
contentKey: computer-architecture.core.cache-organization.write-through-write-back
topicContentKey: computer-architecture.core.cache-organization
slug: write-through-write-back
title: "쓰기 반영 시점: Write-Through와 Write-Back"
summary: "캐시 쓰기 적중을 하위 계층에 언제 반영할지 결정하는 두 정책의 쓰기 트래픽·dirty 교체 비용을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 60
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Handling Stores의 write-through·write-back과 dirty eviction을 확인한다."
---
# 쓰기 반영 시점: Write-Through와 Write-Back

CPU가 캐시에 있는 라인을 수정하면 상위 캐시와 하위 메모리 계층 사이에 값이 달라질 수 있다. Write-through와 write-back은 **쓰기 적중이 발생했을 때 하위 계층에 변경을 언제 반영할지** 정하는 대표 정책이다.

### Write-through는 매 쓰기를 아래 계층에도 전달한다

Write-through 캐시는 캐시 라인을 수정하면서 같은 쓰기를 다음 메모리 계층에도 전달한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Write-Through 캐시의 쓰기 적중 반영 흐름",
  "description": "CPU 쓰기가 캐시에 적중하면 캐시 라인을 갱신하는 동시에 하위 메모리 계층에도 같은 쓰기를 전달한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "cpu", "label": "CPU 쓰기 적중", "detail": "캐시에 존재하는 라인의 값을 수정한다.", "tone": "primary",
        "branches": [
          { "label": "캐시 라인 갱신", "detail": "현재 캐시 복사본에 최신 값을 즉시 반영한다.", "tone": "success" },
          { "label": "하위 계층 쓰기 전달", "detail": "다음 메모리 계층에도 같은 쓰기를 함께 보낸다.", "tone": "warning" }
        ]
      },
      { "id": "sync", "label": "하위 계층 일관 유지", "detail": "write buffer를 통해 지연 영향을 완화하며 최신 값을 반영한다.", "tone": "neutral" }
    ]
  }
}
```

하위 계층이 빠르게 최신 값을 받는다는 장점이 있지만, 같은 라인을 여러 번 수정하면 쓰기 트래픽도 반복해서 발생한다. 실제 하드웨어는 write buffer를 사용해 CPU가 모든 하위 계층 쓰기 완료를 매번 직접 기다리지 않도록 할 수 있다.

### Write-back은 캐시에서 수정한 뒤 나중에 내보낸다

Write-back 캐시는 쓰기 적중에서 캐시 복사본을 수정하고 하위 계층과 달라진 상태를 추적한다(예: dirty bit). 다른 캐시와 쓰기 권한을 조정해야 하는 경우도 있다. 같은 라인을 여러 번 수정해도 하위 계층에는 매번 쓰지 않고, dirty 라인을 교체하기 전 또는 명시적인 clean 등 필요한 경우 수정된 내용을 다음 계층에 반영한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Write-Back 캐시의 지연 반영 및 교체 흐름",
  "description": "쓰기 적중 시 캐시 라인만 수정하고 dirty 표시를 남겼다가, 나중에 해당 라인이 교체될 때 하위 계층에 한꺼번에 기록한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "write", "label": "CPU 쓰기 적중", "detail": "하위 계층에 매번 쓰지 않고 캐시에서만 갱신한다.", "tone": "primary" },
      { "id": "dirty", "label": "캐시 수정 및 Dirty 표시", "badge": "dirty = 1", "detail": "하위 계층과 값이 달라졌음을 dirty 비트로 추적한다.", "tone": "warning" },
      { "id": "evict", "label": "교체 시 하위 계층 반영", "badge": "Eviction Write-Back", "detail": "dirty 라인을 내보낼 때 수정된 블록을 하위 계층에 기록한다.", "tone": "danger" }
    ]
  }
}
```

쓰기 트래픽을 줄일 수 있지만 dirty 라인을 교체할 때 추가 비용이 생긴다. 또한 하위 계층이 잠시 이전 값을 가지고 있을 수 있으므로 캐시 일관성 같은 다른 하드웨어 메커니즘과 함께 동작해야 한다.

### 이 정책은 저장장치의 영속성과 다른 문제다

CPU 캐시에서 write-back한다는 말은 데이터베이스 commit이나 디스크 영속성을 뜻하지 않는다. 여기서 다루는 것은 **휘발성 하드웨어 메모리 계층 안에서 수정된 캐시 라인을 언제 다음 계층에 전달하는가**라는 문제다.

쓰기 적중 정책과 쓰기 미스 정책도 다른 축이다. 다음 Concept에서는 쓰려는 블록이 캐시에 없을 때 라인을 먼저 가져올지 결정하는 write-allocate를 본다.

![쓰기 적중을 가정하며 버퍼링과 실제 전송 시점의 차이는 본문에서 설명합니다.](/learning/computer-architecture/cache-write.svg)

*쓰기 적중을 가정하며 버퍼링과 실제 전송 시점의 차이는 본문에서 설명합니다.*
