---
kind: concept
contentKey: computer-architecture.core.multicore-memory.multicore-shared-memory
topicContentKey: computer-architecture.core.multicore-memory
slug: multicore-shared-memory
title: "멀티코어 공유 메모리(Multicore Shared Memory)"
summary: "여러 코어가 같은 물리 메모리를 공유할 때 코어별 캐시·캐시 일관성·메모리 순서가 각각 맡는 역할을 구분한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2025sp/notes/cachecoherency.html"
    title: "Cornell CS 3410 Spring 2025: Cache Coherency"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "공유 메모리의 캐시 복사본과 VI·MSI 상태, false sharing을 확인한다."
    displayOrder: 1
    relationNote: "도입부의 코어별 캐시와 단일 물리 주소 공간, 공유 복사본을 확인한다."
---
# 멀티코어 공유 메모리(Multicore Shared Memory)

멀티코어 프로세서에서는 여러 코어가 같은 물리 메모리를 공유할 수 있다. 하지만 각 코어에는 자기 레지스터, 파이프라인, store buffer와 코어별 캐시가 있을 수 있으므로 모든 load/store가 하나의 중앙 메모리에서 순서대로 처리되는 것은 아니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "멀티코어 코어별 캐시와 공유 메모리 계층 구조",
  "description": "각 코어가 독립된 코어별 캐시를 거쳐 공유 메모리 계층과 DRAM에 연결되므로 캐시 복사본 일관성과 메모리 순서 관리가 필요하다.",
  "params": {
    "layers": [
      {
        "id": "cores",
        "title": "프로세서 코어 및 코어별 캐시",
        "tone": "primary",
        "nodes": [
          { "id": "ca", "label": "Core A + Private Cache", "badge": "독립 캐시", "tone": "primary" },
          { "id": "cb", "label": "Core B + Private Cache", "badge": "독립 캐시", "tone": "primary" }
        ]
      },
      {
        "id": "shared",
        "title": "공유 메모리 계층",
        "tone": "warning",
        "nodes": [
          { "id": "llc", "label": "공유 하위 캐시 · 인터커넥트", "detail": "일관성 프로토콜과 메모리 요청을 중재한다.", "tone": "warning" }
        ]
      },
      {
        "id": "dram",
        "title": "주 기억장치",
        "tone": "neutral",
        "nodes": [
          { "id": "mem", "label": "공유 DRAM", "detail": "모든 코어가 공유하는 단일 물리 메모리 공간이다." }
        ]
      }
    ],
    "flows": [
      { "from": "ca", "to": "llc", "tone": "primary" },
      { "from": "cb", "to": "llc", "tone": "primary" },
      { "from": "llc", "to": "mem", "label": "하위 메모리 접근", "tone": "warning" }
    ]
  }
}
```

같은 메모리를 여러 코어가 접근할 수 있다는 장점과 함께, 여러 캐시에 존재하는 복사본을 어떻게 일관되게 유지할지와 메모리 연산의 순서를 어떻게 관찰할지가 문제가 된다.

### 캐시 일관성은 같은 위치의 복사본을 다룬다

같은 캐시 라인이 여러 코어별 캐시에 존재할 때 한 코어가 값을 수정하면 다른 코어가 오래된 복사본을 계속 사용하지 않도록 조정해야 한다. 이 문제를 캐시 일관성(cache coherence)이라고 한다.

캐시 일관성은 주로 **같은 메모리 위치의 최신 복사본과 읽기·쓰기 권한**을 관리한다.

### 메모리 순서는 서로 다른 연산의 순서를 다룬다

캐시 일관성이 정상이라고 해서 서로 다른 주소의 모든 load/store가 다른 코어에 프로그램 순서 그대로 관찰된다는 뜻은 아니다. 어떤 메모리 연산 순서를 반드시 보존해야 하는지는 아키텍처의 메모리 일관성 모델(memory consistency model)이 정한다.

즉 두 질문을 분리해야 한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "캐시 일관성(Coherence)과 메모리 순서(Memory Ordering)의 구분",
  "description": "캐시 일관성은 단일 위치의 값과 소유권을 다루고, 메모리 순서는 여러 메모리 연산 간의 관찰 순서를 다룬다.",
  "params": {
    "columns": [
      {
        "title": "캐시 일관성 (Coherence)",
        "badge": "같은 위치 기준",
        "tone": "primary",
        "items": [
          { "label": "대상", "value": "동일한 메모리 주소(캐시 라인)의 여러 복사본" },
          { "label": "보장 범위", "value": "최신 값 가시성과 쓰기 소유권 조정" }
        ]
      },
      {
        "title": "메모리 순서 (Memory Ordering)",
        "badge": "여러 연산 기준",
        "tone": "warning",
        "items": [
          { "label": "대상", "value": "서로 다른 주소를 포함한 여러 load/store 연산" },
          { "label": "보장 범위", "value": "다른 코어에 관찰될 수 있는 연산 순서 계약" }
        ]
      }
    ]
  }
}
```

### 원자성도 별도 문제다

캐시 일관성이 있어도 `x++` 같은 read-modify-write 연산 전체가 자동으로 원자적(atomic)으로 수행되는 것은 아니다. 여러 코어가 같은 이전 값을 읽고 각각 새 값을 쓰면 lost update가 생길 수 있다.

원자적 명령이나 lock 같은 메커니즘은 이런 복합 연산의 원자성을 제공하는 별도 계층이다.

Java 같은 언어의 동시성 정확성은 다시 언어 메모리 모델의 계약으로 판단한다. 하드웨어 캐시 일관성과 메모리 순서는 그 아래에서 런타임이 사용하는 구현 기반이지 Java 동기화를 대신하는 규칙이 아니다.
