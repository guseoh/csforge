---
kind: concept
contentKey: computer-architecture.core.virtual-memory-hardware.page-table-walk
topicContentKey: computer-architecture.core.virtual-memory-hardware
slug: page-table-walk
title: "페이지 테이블 순회(Page-Table Walk)"
summary: "TLB miss 뒤 가상 페이지 번호의 각 인덱스를 따라 페이지 테이블을 읽어 주소 변환과 권한을 확인하는 흐름을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.kernel.org/doc/html/latest/mm/page_tables.html"
    title: "Page Tables — The Linux Kernel documentation"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "hierarchical page table과 large-page mapping의 실제 OS 구조를 확인한다."
    displayOrder: 2
    relationNote: "MMU, TLB, and Page Faults의 TLB miss 후 walk와 상위 단계 leaf 종료를 확인한다."
---
# 페이지 테이블 순회(Page-Table Walk)

TLB에 필요한 주소 변환이 없다면 저장된 매핑 정보를 찾아야 한다. **하드웨어 페이지 테이블 walker가 있는 대표 모델**에서는 MMU가 다단계 페이지 테이블의 가상 페이지 번호를 여러 인덱스로 나눠 루트부터 하위 단계까지 따라간다. 이 과정을 페이지 테이블 순회(page-table walk)라고 한다. 아키텍처마다 탐색을 하드웨어에 맡기는지, OS 소프트웨어가 관리하는 TLB refill handler에 맡기는지 다르다.

![Sv39의 유효한 4KiB leaf 순회 예이며 모든 ISA가 하드웨어 walker를 제공하는 것은 아닙니다.](/learning/computer-architecture/sv39-walk.svg)

*Sv39의 유효한 4KiB leaf 순회 예이며 모든 ISA가 하드웨어 walker를 제공하는 것은 아닙니다.*

### 순회 자체도 메모리 접근을 만든다

페이지 테이블 엔트리도 메모리에 저장되므로 하드웨어 walker 방식에서 TLB miss가 발생하면 주소 변환을 찾기 위한 추가 메모리 접근이 필요하다. 여러 단계를 사용하는 아키텍처라면 최종 매핑에 도달하기까지 여러 엔트리를 읽을 수 있다.

다만 `4-level table이면 항상 DRAM을 정확히 네 번 읽는다`고 단정하면 안 된다. 페이지 테이블 엔트리가 캐시에 있을 수 있고 page-walk cache 같은 별도 하드웨어가 일부 단계를 빠르게 처리할 수도 있다.

### 소프트웨어 TLB refill 모델도 있다

일부 아키텍처에서는 TLB miss를 하드웨어 내부 순회만으로 끝내지 않고 예외를 발생시켜 운영체제의 refill handler가 페이지 테이블의 매핑을 조회하고 TLB 엔트리를 설치한다. Linux/MIPS R4000의 refill handler가 한 예다. 이 경로에서 handler가 변환을 찾아 복귀하는 사건과, 매핑 자체가 없거나 접근이 허용되지 않아 별도의 페이지 폴트 처리가 필요한 사건을 구분해야 한다.

따라서 위 그림과 단계별 메모리 읽기 비용 설명은 **하드웨어 순회가 있는 모델을 중심으로 한 것**이며, 모든 MMU가 동일한 방식과 횟수로 페이지 테이블을 걷는다는 보장은 아니다.

### TLB miss와 page fault를 구분한다

TLB에 엔트리가 없더라도 페이지 테이블에 유효하고 허용된 매핑이 있으면 순회 뒤 정상적으로 접근을 계속할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "TLB Miss 이후 페이지 테이블 순회와 정상 복귀·Page Fault 분기",
  "description": "TLB 미스가 나면 페이지 테이블을 순회해 유효 매핑이 있으면 TLB를 채우고 접근을 계속하며, 매핑 부재나 권한 위반일 때만 Page Fault가 발생한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "miss", "label": "TLB Miss 발생", "detail": "주소 변환 캐시에 요청한 가상 페이지 매핑이 없다.", "tone": "warning" },
      { "id": "walk", "label": "페이지 테이블 순회 (Page-Table Walk)", "detail": "다단계 페이지 테이블을 따라가 엔트리 유효성과 접근 권한을 확인한다.", "tone": "primary",
        "branches": [
          { "label": "TLB 채우기 후 접근 계속", "condition": "유효 매핑 및 권한 허용", "detail": "찾은 변환을 TLB에 채우고 원래 메모리 접근을 정상 완료한다.", "tone": "success" },
          { "label": "Page Fault 예외 발생", "condition": "매핑 없음 · 권한 위반", "detail": "하드웨어 변환을 중단하고 OS 페이지 폴트 핸들러로 제어를 넘긴다.", "tone": "danger" }
        ]
      }
    ]
  }
}
```

즉 TLB miss는 주소 변환 캐시 미스이고, page fault는 페이지 테이블 상태와 접근 조건을 확인한 뒤 정상 주소 변환을 완료할 수 없을 때 발생하는 별도 경로다.

fault 이후 페이지를 준비할지, 접근을 거부할지, 어떤 교체 정책을 사용할지는 OS의 책임이다. 페이지 테이블 순회 하드웨어는 가상 메모리 정책을 결정하지 않는다.
