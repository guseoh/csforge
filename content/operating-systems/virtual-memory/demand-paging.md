---
kind: concept
contentKey: operating-systems.core.virtual-memory.demand-paging
topicContentKey: operating-systems.core.virtual-memory
slug: demand-paging
title: "요구 페이징(Demand Paging)"
summary: "실제 접근할 때까지 페이지의 물리 메모리 준비를 미루는 이유와 첫 접근 비용을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys.pdf"
    title: "Beyond Physical Memory: Mechanisms"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "page fault에서 OS가 translation 상태를 해석하고 page-in 또는 실패를 결정하는 흐름을 확인한다."
    displayOrder: 1
  - url: "https://man7.org/linux/man-pages/man2/mmap.2.html"
    title: "mmap(2) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux mmap의 lazy population과 MAP_POPULATE 같은 explicit prefault 선택지를 구분한다."
    displayOrder: 2
---
# 요구 페이징(Demand Paging)

요구 페이징은 프로세스의 모든 페이지를 시작할 때부터 물리 메모리에 준비하지 않고, **실제로 접근한 페이지를 필요한 시점에 상주시켜 사용하는 정책**이다. 사용하지 않는 코드나 데이터에 미리 프레임과 I/O 비용을 쓰지 않으므로 물리 메모리 사용량과 초기 준비 비용을 줄일 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "요구 페이징에서 첫 접근 시 페이지 폴트로 상주 매핑을 완성하는 흐름이다",
  "description": "가상 매핑만 만들어 둔 미접근 페이지에 처음 접근하면 페이지 폴트가 발생하고, 커널이 프레임과 내용을 준비해 상주 매핑으로 실행을 이어간다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "vmap",
        "label": "가상 매핑(virtual mapping) 생성",
        "detail": "프로세스 주소 공간에 영역만 먼저 등록한다.",
        "tone": "neutral"
      },
      {
        "id": "unres",
        "label": "아직 접근하지 않은 페이지",
        "detail": "물리 프레임이 연결되지 않은 비대응 상태이다.",
        "tone": "neutral"
      },
      {
        "id": "fault",
        "label": "첫 접근(first access) → 페이지 폴트",
        "badge": "page fault",
        "detail": "MMU가 유효한 물리 매핑이 없음을 감지해 커널로 트랩한다.",
        "tone": "warning"
      },
      {
        "id": "prep",
        "label": "프레임 및 페이지 내용 준비",
        "detail": "빈 프레임을 할당하고 0 초기화 또는 파일·스왑에서 적재한다.",
        "tone": "primary"
      },
      {
        "id": "cont",
        "label": "상주 매핑(resident)으로 실행 계속",
        "detail": "페이지 테이블을 갱신하고 중단된 명령어를 재실행한다.",
        "tone": "success"
      }
    ]
  }
}
```

### 비용을 없애는 것이 아니라 뒤로 미룬다

필요한 페이지를 나중에 준비하므로 첫 접근에서 페이지 폴트 비용을 지불한다. 익명 페이지라면 새 프레임을 준비하면 될 수 있고, 파일 기반 페이지가 메모리에 없다면 저장 장치에서 내용을 읽어와야 할 수도 있다.

그래서 큰 작업 집합(working set)을 처음 한 번 순회하면 차가운 상태에서 페이지 폴트가 몰릴 수 있고, 이후 필요한 페이지가 메모리에 상주한 상태에서는 훨씬 빠르게 보일 수 있다.

### 물리 메모리가 부족하면 페이지 교체와 연결된다

여유 프레임이 충분할 때는 새 페이지를 준비하면 되지만 메모리 압박이 커지면 기존 상주 페이지 가운데 하나를 내보내 프레임을 확보해야 할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "물리 메모리 부족 시 요구 페이징이 페이지 교체와 연결되는 흐름이다",
  "description": "페이지 폴트 처리 중 빈 프레임이 없으면 페이지 교체(replacement)로 프레임을 확보한 뒤 새 페이지를 준비하고 매핑을 갱신한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "acc",
        "label": "요구 접근 → 페이지 폴트",
        "detail": "미상주 가상 페이지 접근으로 커널이 개입한다.",
        "tone": "warning"
      },
      {
        "id": "free",
        "label": "가용 프레임(free frame) 확인",
        "detail": "즉시 할당할 수 있는 빈 물리 프레임이 있는지 검사한다.",
        "tone": "primary"
      },
      {
        "id": "rep",
        "label": "부족 시 페이지 교체(replacement)",
        "badge": "eviction",
        "detail": "기존 상주 페이지 중 희생자를 선택해 내보내고 프레임을 확보한다.",
        "tone": "danger"
      },
      {
        "id": "load",
        "label": "대상 페이지 준비",
        "detail": "확보한 프레임에 필요한 페이지 내용을 채운다.",
        "tone": "primary"
      },
      {
        "id": "upd",
        "label": "페이지 테이블 매핑 갱신",
        "detail": "새 물리 프레임 주소를 기록하고 실행을 재개한다.",
        "tone": "success"
      }
    ]
  }
}
```

요구 페이징의 핵심은 **필요하지 않은 페이지의 물리 메모리 비용을 미루는 대신, 실제 첫 접근에서 페이지 폴트와 페이지 준비 비용을 지불하는 정책**이라는 점이다.