---
kind: concept
contentKey: computer-architecture.core.cache-organization.write-allocate
topicContentKey: computer-architecture.core.cache-organization
slug: write-allocate
title: "쓰기 할당(Write Allocate)"
summary: "쓰기 미스에서 해당 라인을 캐시로 가져올지 우회할지 결정하는 write-allocate와 no-write-allocate를 비교한다."
level: 2
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Handling Stores의 write-allocate와 no write-allocate를 비교한다."
---
# 쓰기 할당(Write Allocate)

Write-through와 write-back은 **이미 캐시에 있는 라인을 수정했을 때** 하위 계층에 언제 반영할지를 정한다. 반면 write-allocate와 no-write-allocate는 **쓰려는 블록이 캐시에 없을 때** 무엇을 할지를 정한다.

두 정책은 서로 다른 선택 축이다.

### Write-allocate는 라인을 먼저 가져온다

Write-allocate에서는 쓰기 미스가 나면 해당 메모리 블록을 캐시 라인으로 가져온 뒤 대상 바이트나 워드를 수정한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Write-Allocate 쓰기 미스 처리 흐름",
  "description": "쓰기 미스가 발생하면 하위 계층에서 해당 메모리 블록을 먼저 캐시 라인으로 채운 뒤 캐시 안에서 값을 수정한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "miss", "label": "쓰기 미스 (Write Miss)", "detail": "수정할 주소의 블록이 현재 캐시에 없다.", "tone": "warning" },
      { "id": "fill", "label": "하위 계층에서 라인 채우기", "badge": "Line Fill", "detail": "하위 캐시 또는 메인 메모리에서 해당 블록을 캐시 라인으로 적재한다.", "tone": "primary" },
      { "id": "mod", "label": "캐시 라인 수정", "detail": "적재된 캐시 라인의 대상 바이트나 워드를 갱신해 지역성을 활용한다.", "tone": "success" }
    ]
  }
}
```

같은 라인을 곧 다시 읽거나 여러 번 수정할 가능성이 높다면 지역성을 활용할 수 있다. 그래서 write-back 캐시와 잘 어울리는 경우가 많다.

대신 한 번만 쓰고 다시 사용하지 않을 데이터라도 라인 채우기 트래픽이 발생할 수 있다.

### No-write-allocate는 캐시에 넣지 않고 아래로 보낸다

No-write-allocate에서는 쓰기 미스가 난 블록을 캐시에 채우지 않고 하위 계층 쓰기 경로로 전달한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "No-Write-Allocate 쓰기 미스 우회 흐름",
  "description": "쓰기 미스가 발생해도 블록을 캐시에 적재하지 않고 하위 메모리 계층으로 직접 쓰기를 전달한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "miss", "label": "쓰기 미스 (Write Miss)", "detail": "수정할 블록이 캐시에 존재하지 않는다.", "tone": "warning" },
      { "id": "bypass", "label": "캐시 채우기 생략", "badge": "No Line Fill", "detail": "불필요한 캐시 오염을 막기 위해 라인을 적재하지 않는다.", "tone": "neutral" },
      { "id": "lower", "label": "하위 계층 직접 쓰기", "detail": "쓰기 요청을 하위 캐시나 메모리 쓰기 경로로 전달한다.", "tone": "primary" }
    ]
  }
}
```

한 번만 쓰는 스트리밍 작업 부하라면 불필요한 라인 채우기와 캐시 오염을 줄일 수 있다. 반대로 같은 블록을 곧 다시 읽거나 수정한다면 지역성 이점을 놓쳐 이후 접근에서 다시 미스가 날 수 있다.

### 쓰기 적중 정책과 미스 정책을 따로 생각한다

대표적으로 write-back + write-allocate, write-through + no-write-allocate 조합을 자주 설명하지만 이것을 모든 CPU의 고정 규칙으로 외울 필요는 없다. 핵심은 두 질문을 분리하는 것이다.

1. 캐시 쓰기 적중을 하위 계층에 언제 반영할 것인가?
2. 쓰기 미스에서 블록을 캐시에 가져올 것인가?

이 두 축을 분리하면 쓰기 정책의 동작을 훨씬 명확하게 이해할 수 있다.
