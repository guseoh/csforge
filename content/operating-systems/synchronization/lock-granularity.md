---
kind: concept
contentKey: operating-systems.core.synchronization.lock-granularity
topicContentKey: operating-systems.core.synchronization
slug: lock-granularity
title: "잠금 세분성(Lock Granularity)"
summary: "하나의 큰 락과 여러 작은 락 사이의 정확성·병렬성·복잡도 절충을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 60
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf"
    title: "Operating Systems: Three Easy Pieces — Locks"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "mutex/lock이 atomic primitive를 이용해 critical section의 mutual exclusion을 구현하는 방식을 확인한다."
    displayOrder: 1
---
# 잠금 세분성(Lock Granularity)

잠금 세분성은 **하나의 락이 어느 범위의 상태를 함께 보호할지**에 대한 선택이다. 큰 범위를 하나의 락으로 보호하면 규칙은 단순해지지만 서로 독립적인 작업까지 직렬화될 수 있고, 작은 범위로 나누면 병렬성은 늘 수 있지만 여러 락 사이의 관계를 관리해야 한다.

| 구분 | 거친 잠금(Coarse-grained) | 세밀한 잠금(Fine-grained) |
| --- | --- | --- |
| 보호 범위 | 큰 상태를 하나로 묶음 | 작은 독립 영역으로 나눔 |
| 추론 난이도 | 비교적 단순 | 여러 락 관계가 복잡 |
| 병렬성 | 독립 작업도 기다릴 수 있음 | 다른 영역은 병렬 가능 |
| 주요 위험 | 전역 락 병목 | 락 순서·교착·복합 불변 조건 |

### 세밀한 잠금은 상태도 실제로 분리 가능해야 한다

예를 들어 해시 테이블을 버킷별 락으로 나누면 서로 다른 버킷의 갱신은 동시에 진행할 수 있다. 하지만 크기 조정(resize)처럼 여러 버킷의 매핑을 한꺼번에 변경하는 연산은 하나의 버킷 락만으로 보호할 수 없다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "버킷별 세밀한 락 분할과 다중 버킷 변경(resize)의 동기화 경계이다",
  "description": "평상시에는 L0·L1·L2가 각 버킷을 독립 보호하지만, resize처럼 여러 버킷을 동시에 변경할 때는 추가적인 전역 동기화가 필요하다.",
  "params": {
    "layers": [
      {
        "id": "locks",
        "title": "세밀한 버킷 락",
        "tone": "primary",
        "nodes": [
          {
            "id": "l0",
            "label": "락 L0",
            "tone": "primary"
          },
          {
            "id": "l1",
            "label": "락 L1",
            "tone": "primary"
          },
          {
            "id": "l2",
            "label": "락 L2",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "buckets",
        "title": "분할된 자료구조 버킷",
        "tone": "success",
        "nodes": [
          {
            "id": "b0",
            "label": "bucket 0"
          },
          {
            "id": "b1",
            "label": "bucket 1"
          },
          {
            "id": "b2",
            "label": "bucket 2"
          }
        ]
      },
      {
        "id": "global",
        "title": "다중 버킷 변경 연산",
        "tone": "warning",
        "nodes": [
          {
            "id": "resize",
            "label": "resize 연산",
            "detail": "여러 bucket을 함께 변경하므로 추가 동기화 필요",
            "tone": "warning"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "l0",
        "to": "b0",
        "label": "단독 보호"
      },
      {
        "from": "l1",
        "to": "b1",
        "label": "단독 보호"
      },
      {
        "from": "l2",
        "to": "b2",
        "label": "단독 보호"
      },
      {
        "from": "resize",
        "to": "buckets",
        "label": "다중 버킷 조정",
        "tone": "warning"
      }
    ]
  }
}
```

세밀한 잠금에서 어려운 점은 락 수 자체가 아니라 **여러 락을 동시에 필요로 하는 연산의 불변 조건과 획득 순서**다. 획득 순서가 일관되지 않으면 교착 상태 가능성도 커진다.

잠금 세분성의 핵심은 **정확성을 유지할 만큼 충분한 범위를 보호하면서, 서로 독립적인 작업까지 불필요하게 직렬화하지 않도록 보호 영역을 정하는 것**이다.
