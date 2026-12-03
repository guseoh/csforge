---
kind: concept
contentKey: computer-architecture.core.virtual-memory-hardware.mmu
topicContentKey: computer-architecture.core.virtual-memory-hardware
slug: mmu
title: "메모리 관리 장치(MMU)"
summary: "CPU 메모리 접근마다 가상 주소를 물리 주소로 변환하고 접근 권한을 검사하는 MMU의 역할을 OS 정책과 구분한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/vm.html"
    title: "Cornell CS 3410 Spring 2026: Virtual Memory"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "가상·물리 주소, MMU의 변환·권한과 페이지 테이블·TLB를 학습한다."
    displayOrder: 1
    relationNote: "The Memory Management Unit과 Other Data in the Page Table의 주소 변환·R/W/X 권한을 확인한다."
---
# 메모리 관리 장치(MMU)

MMU(Memory Management Unit)는 CPU가 사용하는 가상 주소를 물리 주소로 변환하고, 해당 접근이 허용되는지 확인하는 하드웨어다. Load, store, instruction fetch가 모두 이 주소 변환과 권한 검사의 영향을 받는다.

MMU는 페이지 테이블과 TLB에 저장된 매핑을 이용한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "MMU의 가상 주소 변환과 접근 권한 검사 흐름",
  "description": "CPU가 요청한 가상 주소가 MMU를 거치며 물리 주소로 변환되는 동시에 읽기·쓰기·실행 및 권한 수준 검사가 함께 집행된다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "va", "label": "가상 주소 (Virtual Address)", "detail": "load, store, instruction fetch 요청마다 전달된다.", "tone": "primary" },
      { "id": "mmu", "label": "MMU 변환 및 권한 검사", "badge": "TLB · 페이지 테이블", "detail": "주소 변환(translation)과 접근 권한(permission check)을 동시에 수행한다.", "tone": "warning",
        "branches": [
          { "label": "권한 허용 및 변환 성공", "condition": "유효 매핑 · 권한 일치", "detail": "물리 주소로 메모리 접근을 진행한다.", "tone": "success" },
          { "label": "Fault / Exception 발생", "condition": "매핑 없음 · 권한 위반", "detail": "정상 접근을 중단하고 OS 예외 핸들러로 제어를 넘긴다.", "tone": "danger" }
        ]
      },
      { "id": "pa", "label": "물리 주소 (Physical Address)", "detail": "변환된 물리 프레임 주소로 캐시·메모리에 접근한다.", "tone": "success" }
    ]
  }
}
```

### 주소 변환과 권한 검사를 함께 수행한다

페이지 매핑에는 물리 프레임 정보뿐 아니라 읽기·쓰기·실행과 권한 수준에 관한 정보가 포함될 수 있다. 따라서 사용자 프로세스가 임의의 가상 주소 값을 만든다고 해서 커널이나 다른 프로세스의 물리 메모리를 읽을 수 있는 것은 아니다.

현재 매핑에 필요한 권한이 없다면 MMU는 정상 메모리 접근을 완료하지 않고 아키텍처가 정한 fault 또는 exception을 발생시킨다.

### TLB는 빠른 주소 변환 경로다

매 메모리 접근마다 페이지 테이블을 여러 단계 읽는 것은 비용이 크다. 그래서 최근 주소 변환은 TLB에 캐시한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "TLB 조회 적중(Hit)과 미스(Miss) 처리 경로",
  "description": "가상 페이지 번호를 TLB에서 찾으면 물리 프레임을 즉시 사용하고, 미스 시 페이지 테이블 순회(또는 소프트웨어 refill)로 변환 정보를 확보한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "vpn", "label": "가상 페이지 번호 → TLB 조회", "detail": "최근 주소 변환 캐시(TLB)에서 매핑 존재 여부를 확인한다.", "tone": "primary",
        "branches": [
          { "label": "물리 프레임 즉시 사용", "condition": "TLB Hit", "detail": "페이지 테이블 순회 없이 빠르게 물리 주소를 완성한다.", "tone": "success" },
          { "label": "Page-Table Walk 수행", "condition": "TLB Miss", "detail": "하드웨어 walker 또는 소프트웨어 refill로 매핑을 찾아 TLB를 갱신한다.", "tone": "warning" }
        ]
      },
      { "id": "acc", "label": "주소 변환 확보 후 메모리 접근", "detail": "유효하고 허용된 매핑이 확인되면 원래 접근을 계속 진행한다.", "tone": "success" }
    ]
  }
}
```

위 그림의 **TLB miss → 하드웨어 페이지 테이블 순회**는 하드웨어 주소 변환 walker를 갖춘 구현의 대표 흐름이다. TLB를 소프트웨어가 관리하는 아키텍처에서는 TLB miss가 예외를 일으키고 OS의 refill handler가 매핑을 찾아 TLB 엔트리를 설치할 수도 있다. 대표적으로 MIPS R4000 계열에는 소프트웨어 TLB refill 경로가 있다.

TLB miss는 page fault와 같은 뜻이 아니다. TLB에 엔트리가 없어도 페이지 테이블에 유효하고 접근 가능한 매핑이 있다면 하드웨어 순회 또는 소프트웨어 refill 후 정상적으로 접근을 계속할 수 있다.

### MMU는 메모리 정책을 결정하는 주체가 아니다

MMU는 OS가 만든 매핑과 아키텍처가 정의한 권한을 **집행**한다. 어느 프로세스에 어떤 가상 주소 범위를 줄지, demand paging에서 어떤 페이지를 준비할지, 메모리 압박 상황에서 어떤 페이지를 회수할지는 OS의 정책이다.

즉 하드웨어와 OS의 역할을 다음처럼 나눌 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "가상 메모리에서의 OS(정책 구성)와 MMU(하드웨어 집행) 역할 분리",
  "description": "운영체제가 페이지 테이블 매핑과 메모리 정책을 구성하면, MMU 하드웨어가 매 접근마다 주소 변환과 보호 규칙을 집행한다.",
  "params": {
    "columns": [
      {
        "title": "운영체제 (OS)",
        "badge": "매핑과 정책 구성",
        "tone": "primary",
        "items": [
          { "label": "책임", "value": "가상 주소 공간 배치, 페이지 테이블 매핑 생성, 회수·할당 정책 결정" }
        ]
      },
      {
        "title": "메모리 관리 장치 (MMU)",
        "badge": "변환과 보호 집행",
        "tone": "success",
        "items": [
          { "label": "책임", "value": "OS가 설정한 매핑과 권한 규칙에 따라 주소 변환과 접근 보호를 집행" }
        ]
      }
    ]
  }
}
```

다음 Concept에서는 TLB miss 뒤 페이지 테이블을 실제로 따라가는 페이지 테이블 순회를 본다.
