---
kind: concept
contentKey: computer-architecture.core.multicore-memory.cache-coherence-problem
topicContentKey: computer-architecture.core.multicore-memory
slug: cache-coherence-problem
title: "캐시 일관성 문제(Cache Coherence Problem)"
summary: "여러 코어의 캐시에 같은 메모리 라인 복사본이 있을 때 쓰기 이후 최신 값을 일관되게 유지해야 하는 문제를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2025sp/notes/cachecoherency.html"
    title: "Cornell CS 3410 Spring 2025: Cache Coherency"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "공유 메모리의 캐시 복사본과 VI·MSI 상태, false sharing을 확인한다."
    displayOrder: 1
    relationNote: "도입부의 코어별 캐시 복사본과 공유 주소 공간의 문제를 확인한다."
---
# 캐시 일관성 문제(Cache Coherence Problem)

여러 코어가 같은 물리 캐시 라인을 읽으면 각 코어별 캐시에 그 라인의 복사본이 존재할 수 있다. 이후 Core A가 값을 수정했는데 Core B가 아무 조치 없이 이전 복사본을 계속 사용한다면 같은 메모리 위치에 대해 서로 다른 값을 최신이라고 보게 된다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "멀티코어 캐시 복사본 불일치(Stale Copy) 문제",
  "description": "Core A와 Core B가 같은 라인 X=10을 각각 캐시에 가진 상태에서 Core A가 X=20을 쓰면, 조치 없이 남은 Core B의 복사본은 오래된 값이 된다.",
  "params": {
    "columns": [
      {
        "title": "Core A 코어별 캐시",
        "badge": "최신 수정본",
        "tone": "primary",
        "items": [
          { "label": "초기 상태", "value": "line X = 10" },
          { "label": "쓰기 수행", "value": "line X = 20으로 갱신", "tone": "primary" }
        ]
      },
      {
        "title": "Core B 코어별 캐시",
        "badge": "일관성 미조치 시 문제",
        "tone": "danger",
        "items": [
          { "label": "초기 상태", "value": "line X = 10" },
          { "label": "조치 없을 때", "value": "이전 복사본(old copy = 10)을 계속 읽는 불일치 발생", "tone": "danger" }
        ]
      }
    ]
  }
}
```

캐시 일관성은 이런 **같은 라인의 여러 복사본을 일관되게 관리하는 문제**다.

### 쓰려면 다른 복사본과 조정해야 한다

무효화(invalidation) 기반 프로토콜을 단순화하면 한 코어가 공유 라인에 쓰기 전에 쓰기 권한을 얻고, 다른 캐시에 있는 복사본을 무효 상태로 만들 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "무효화(Invalidation) 기반 쓰기 소유권 확보 흐름",
  "description": "공유 중인 라인 X에 Core A가 쓰려면 먼저 Core B의 복사본을 무효화한 뒤 Core A가 단독 쓰기 소유권을 획득한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "shared", "label": "Core A·B 모두 라인 X 보유", "badge": "공유 상태", "tone": "neutral" },
      { "id": "req", "label": "Core A 쓰기 요청", "detail": "쓰기 권한을 얻기 위해 일관성 프로토콜 요청을 발행한다.", "tone": "primary" },
      { "id": "inv", "label": "Core B 복사본 무효화", "badge": "Invalidated", "detail": "Core B가 오래된 값을 읽지 못하도록 복사본을 무효 상태로 전환한다.", "tone": "warning" },
      { "id": "own", "label": "Core A 쓰기 소유권 획득", "detail": "안전하게 라인 X를 수정하고 이후 B의 읽기 요청에 최신 값을 공급한다.", "tone": "success" }
    ]
  }
}
```

이후 B가 다시 X를 읽으면 무효화된 복사본을 사용할 수 없으므로 캐시 일관성 요청을 통해 최신 데이터를 얻어야 한다.

### 캐시 일관성은 보통 캐시 라인 단위로 동작한다

프로그래머는 필드 하나를 수정한다고 생각하지만 하드웨어는 보통 캐시 라인 단위로 소유권과 상태를 관리한다. 그래서 같은 라인 안의 서로 다른 변수도 서로 영향을 줄 수 있다. 이것이 거짓 공유로 이어진다.

### 캐시 일관성이 모든 동시성 문제를 해결하지는 않는다

캐시 일관성은 같은 위치의 캐시 복사본을 일관되게 관리하지만 `x++` 같은 read-modify-write 연산 전체를 원자적으로 만들지는 않는다. 초기 x=0에서 두 코어가 원자적 RMW가 아닌 읽기·계산·쓰기 모형으로 각각 0을 읽은 뒤 각각 1을 쓰면 최종 값은 1이 될 수 있다. 두 쓰기의 순서를 일관되게 관리하는 것만으로 두 읽기 사이에 경쟁이 없도록 보호하는 것은 아니다. 실제 언어·ISA의 명령어 분해나 메모리 모델을 이 모형에 고정하지 않는다. 서로 다른 주소 사이의 순서도 캐시 일관성 하나만으로 정해지지 않는다.

즉 다음을 분리해야 한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "캐시 일관성·원자성·메모리 순서의 책임 분리",
  "description": "캐시 일관성은 단일 라인의 최신 복사본만 관리하며, 복합 연산의 원자성과 여러 주소 간의 관찰 순서는 별도 메커니즘의 책임이다.",
  "params": {
    "columns": [
      {
        "title": "일관성 (Coherence)",
        "badge": "단일 라인 기준",
        "tone": "primary",
        "items": [
          { "label": "역할", "value": "같은 캐시 라인의 최신 복사본과 읽기·쓰기 권한 관리" }
        ]
      },
      {
        "title": "원자성 (Atomicity)",
        "badge": "복합 연산 기준",
        "tone": "warning",
        "items": [
          { "label": "역할", "value": "x++ 같은 read-modify-write 복합 연산을 중단 없이 하나처럼 수행" }
        ]
      },
      {
        "title": "메모리 순서 (Ordering)",
        "badge": "다중 주소 기준",
        "tone": "success",
        "items": [
          { "label": "역할", "value": "서로 다른 주소에 대한 여러 메모리 연산의 관찰 순서 규정" }
        ]
      }
    ]
  }
}
```

다음 Concept에서는 실제 캐시 일관성 프로토콜이 라인마다 어떤 상태와 소유권을 추적하는지 본다.

![캐시 일관성은 같은 라인의 권한과 최신 데이터 위치를 조정하며 복합 연산의 원자성을 자동 제공하지 않습니다.](/learning/computer-architecture/coherence-states.svg)

*캐시 일관성은 같은 라인의 권한과 최신 데이터 위치를 조정하며 복합 연산의 원자성을 자동 제공하지 않습니다.*
