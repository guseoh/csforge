---
kind: concept
contentKey: operating-systems.core.filesystem.page-cache
topicContentKey: operating-systems.core.filesystem
slug: page-cache
title: "페이지 캐시(Page Cache)"
summary: "파일 데이터를 메모리에 유지해 저장 장치 I/O를 줄이는 대신 더티 페이지 쓰기 반영과 메모리 압박을 만드는 흐름을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 80
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/file-implementation.pdf"
    title: "File System Implementation"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "inode, directory entry, data block, allocation 구조가 file-system access path를 만드는 방식을 확인한다."
    relationNote: "이 Concept에서는 파일 시스템 경로의 배경을 확인하는 보조 자료로 사용한다. page cache 자체의 동작은 Linux 공식 문서를 함께 본다."
    displayOrder: 1
  - url: "https://docs.kernel.org/admin-guide/mm/concepts.html"
    title: "Concepts overview — Linux kernel documentation"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "파일 읽기와 쓰기가 page cache를 거치는 방식, dirty page와 backing storage 동기화, 메모리 회수의 기본 경계를 확인한다."
    displayOrder: 2
  - url: "https://toss.tech/article/flink-realtime-frequency-capping"
    title: "Apache Flink + RocksDB 튜닝으로 광고 Frequency Capping 실시간 집계를 일주일까지 확장하기"
    referenceType: COMPANY_TECH_BLOG
    language: ko
    depth: article
    recommendation: "Direct I/O로 OS page cache를 우회했을 때 cache miss와 메모리 제어의 절충이 어떻게 바뀌는지 실제 운영 사례로 확인한다."
    displayOrder: 3
---
# 페이지 캐시(Page Cache)

페이지 캐시는 **파일 데이터를 물리 메모리에 보관해 반복되는 저장 장치 I/O를 줄이는 운영체제 캐시**다. 파일을 읽을 때 필요한 페이지가 이미 캐시에 있으면 저장 장치에서 다시 읽지 않고 메모리에 있는 데이터를 사용할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "페이지 캐시를 거치는 파일 읽기 경로이다",
  "description": "파일 읽기 시 먼저 페이지 캐시를 조회해 적중하면 메모리의 데이터를 즉시 사용하고, 미스하면 저장장치에서 읽어 캐시에 보관한 뒤 반환한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "req",
        "label": "파일 읽기 요청",
        "detail": "애플리케이션이 파일 데이터를 요청한다.",
        "tone": "neutral"
      },
      {
        "id": "lookup",
        "label": "페이지 캐시 조회",
        "detail": "해당 파일 오프셋의 페이지가 메모리에 있는지 확인한다.",
        "tone": "primary",
        "branches": [
          {
            "condition": "hit",
            "label": "메모리 데이터 즉시 사용",
            "detail": "디스크 I/O 없이 캐시된 페이지를 반환한다.",
            "tone": "success"
          },
          {
            "condition": "miss",
            "label": "저장장치 읽기 후 캐시 보관",
            "detail": "저장장치에서 페이지를 적재해 캐시에 넣고 사용한다.",
            "tone": "warning"
          }
        ]
      }
    ]
  }
}
```

### 읽기에서는 지역성을 재사용한다

같은 파일 구간을 다시 읽거나 순차 접근을 수행하면 이미 메모리에 있는 페이지와 미리 읽기(readahead)를 이용해 저장 장치 지연을 줄일 수 있다. 그래서 차가운 캐시(cold cache)의 첫 읽기와 따뜻한 캐시(warm cache)의 반복 읽기는 크게 다른 성능을 보일 수 있다.

### 쓰기에서는 더티 페이지가 생길 수 있다

버퍼링된 쓰기(buffered write)는 커널 페이지 캐시의 페이지를 수정하고 더티 상태로 만든 뒤 애플리케이션에 반환될 수 있다. 더티 페이지는 이후 쓰기 반영(write-back)을 통해 저장 장치 쪽으로 전달된다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "더티 페이지 생성과 비동기 write-back 쓰기 흐름이다",
  "description": "애플리케이션 쓰기가 먼저 페이지 캐시를 더티 페이지로 표시한 뒤, 이후 write-back 과정을 거쳐 저장장치에 반영되는 순서이다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "write",
        "label": "애플리케이션 write",
        "detail": "커널로 쓰기 데이터 전달",
        "tone": "neutral"
      },
      {
        "id": "dirty",
        "label": "더티 페이지 캐시",
        "badge": "dirty",
        "detail": "메모리 페이지가 변경되어 미반영 상태로 표시",
        "tone": "warning"
      },
      {
        "id": "wb",
        "label": "write-back",
        "detail": "백그라운드 또는 동기화 요청으로 플러시 수행",
        "tone": "primary"
      },
      {
        "id": "disk",
        "label": "저장장치 반영",
        "detail": "영속 저장 매체에 변경 사항 기록",
        "tone": "success"
      }
    ]
  }
}
```

페이지 캐시에서 최신 데이터를 읽을 수 있다는 사실과 전원 손실 이후에도 그 데이터가 남는다는 영속성 보장은 다르다.

### 페이지 캐시도 물리 메모리를 사용한다

파일 기반 캐시 페이지도 다른 프로세스 메모리와 같은 물리 메모리 용량을 사용한다. 메모리 압박이 생기면 깨끗한 캐시 페이지를 회수하거나 더티 페이지의 쓰기 반영이 필요할 수 있다.

페이지 캐시의 핵심은 **저장 장치 데이터를 메모리에서 재사용해 I/O를 줄이는 대신 더티 페이지의 쓰기 반영과 물리 메모리 압박이라는 별도 상태를 만든다는 점**이다.