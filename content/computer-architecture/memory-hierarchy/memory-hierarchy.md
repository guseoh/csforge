---
kind: concept
contentKey: computer-architecture.core.memory-hierarchy.memory-hierarchy
topicContentKey: computer-architecture.core.memory-hierarchy
slug: memory-hierarchy
title: "메모리 계층 구조(Memory Hierarchy)"
summary: "레지스터·캐시·DRAM·저장장치를 계층으로 두고 지역성을 이용해 평균 접근 비용을 낮추는 이유를 설명한다."
level: 1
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
    relationNote: "The Memory Bottleneck과 A Hierarchy of Caches의 용량·비용·지연 절충을 확인한다."
---
# 메모리 계층 구조(Memory Hierarchy)

CPU가 필요한 모든 데이터를 DRAM이나 저장장치에서 매번 가져온다면 연산보다 메모리를 기다리는 시간이 더 길어질 수 있다. 반대로 CPU에 가까운 매우 빠른 저장 공간을 큰 용량으로 만드는 것은 비용·면적·전력 때문에 어렵다.

그래서 컴퓨터 시스템은 서로 다른 특성을 가진 저장 공간을 계층으로 배치한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "컴퓨터 메모리 계층 구조의 속도·용량·비용 스펙트럼",
  "description": "레지스터에서 캐시, DRAM, 저장장치로 내려갈수록 용량은 커지고 단가는 낮아지지만 접근 지연 시간은 길어진다.",
  "params": {
    "layers": [
      {
        "id": "reg",
        "title": "레지스터 (Register)",
        "subtitle": "가장 빠름 · 가장 작음 · 가장 비쌈",
        "tone": "success",
        "nodes": [
          { "id": "r1", "label": "CPU 레지스터 파일", "badge": "최소 지연", "tone": "success" }
        ]
      },
      {
        "id": "cache",
        "title": "CPU 캐시 계층",
        "subtitle": "지역성을 이용해 자주 쓰는 블록을 가까이 보관",
        "tone": "primary",
        "nodes": [
          { "id": "l1", "label": "L1 / L2 / L3 Cache", "badge": "SRAM", "tone": "primary" }
        ]
      },
      {
        "id": "dram",
        "title": "메인 메모리",
        "subtitle": "중간 용량과 지연 시간",
        "tone": "warning",
        "nodes": [
          { "id": "mem", "label": "DRAM", "badge": "주 기억장치", "tone": "warning" }
        ]
      },
      {
        "id": "disk",
        "title": "보조 저장장치",
        "subtitle": "느림 · 대용량 · 저렴함",
        "tone": "neutral",
        "nodes": [
          { "id": "st", "label": "SSD / HDD Storage", "badge": "비휘발성" }
        ]
      }
    ],
    "flows": [
      { "from": "r1", "to": "l1", "label": "미스 시 하위 조회", "tone": "primary" },
      { "from": "l1", "to": "mem", "label": "캐시 미스", "tone": "warning" },
      { "from": "mem", "to": "st", "label": "페이지 폴트·I/O", "tone": "neutral" }
    ]
  }
}
```

CPU에 가까운 계층은 작고 빠르며, 아래 계층으로 갈수록 더 크고 느리다. 위 계층은 아래 계층 데이터의 일부를 보관한다. 요청한 데이터가 가까운 계층에 있으면 빠르게 사용하고, 없다면 다음 계층에서 가져온다.

### 작은 캐시가 효과적인 이유는 지역성이다

프로그램은 모든 주소를 완전히 무작위로 접근하는 경우보다 최근 사용한 값을 다시 쓰거나 가까운 주소를 연속으로 사용하는 경우가 많다. 이런 접근 패턴을 지역성(locality)이라고 한다.

작은 캐시는 전체 메모리를 담지 못하지만, **곧 다시 사용할 가능성이 높은 일부 데이터**를 가까이 두면 많은 요청을 빠르게 처리할 수 있다.

### 적중과 미스 경로를 함께 봐야 한다

가까운 계층에서 데이터를 찾으면 적중(hit)이고, 찾지 못해 다음 계층으로 내려가면 미스(miss)다. 캐시 성능은 적중이 얼마나 자주 나는지만으로 결정되지 않는다. 적중 한 번의 비용과 미스가 발생했을 때 다음 계층을 기다리는 비용도 함께 봐야 한다.

단순화한 한 단계 캐시 모델에서는 다음 관계로 생각할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "단순 캐시 모델의 평균 접근 시간(AMAT) 구성 요소",
  "description": "평균 접근 시간은 기본 적중 시간(hit time)에 미스율과 미스 패널티의 곱을 더해 결정된다.",
  "params": {
    "columns": [
      {
        "title": "Hit Time (기본 경로)",
        "badge": "매 접근마다 지불",
        "tone": "success",
        "items": [
          { "label": "의미", "value": "가까운 캐시에서 적중 여부를 확인하고 데이터를 얻는 시간" },
          { "label": "영향", "value": "모든 메모리 접근에 공통으로 더해진다", "tone": "success" }
        ]
      },
      {
        "title": "Miss Rate × Miss Penalty",
        "badge": "미스 시 추가 비용",
        "tone": "warning",
        "items": [
          { "label": "의미", "value": "미스 발생 비율에 하위 계층 대기 비용을 곱한 평균 부담" },
          { "label": "관계식", "value": "평균 접근 시간 ≈ hit time + miss rate × miss penalty", "tone": "warning" }
        ]
      }
    ]
  }
}
```

실제 CPU는 여러 캐시 계층과 병렬 메모리 요청을 사용하므로 더 복잡하지만, 이 식은 메모리 계층의 핵심 절충 관계를 보여 준다.

OS page cache, DB buffer pool, application cache도 데이터를 재사용한다는 공통점은 있지만 CPU 캐시와 같은 하드웨어 메커니즘은 아니다. 여기서는 하드웨어 메모리 계층만 다룬다.
