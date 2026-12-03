---
kind: concept
contentKey: operating-systems.core.deadlock.deadlock-prevention
topicContentKey: operating-systems.core.deadlock
slug: deadlock-prevention
title: "교착 예방(Deadlock Prevention)"
summary: "코프먼 조건 중 하나를 구조적으로 깨 교착 상태 자체가 성립하지 못하게 만드는 전략을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf"
    title: "Operating Systems: Three Easy Pieces — Common Concurrency Problems"
    referenceType: BOOK
    language: en
    depth: chapter
    recommendation: "deadlock의 dependency cycle, Coffman conditions와 prevention 전략을 확인한다."
    displayOrder: 1
  - url: "https://docs.kernel.org/locking/lockdep-design.html"
    title: "Runtime locking correctness validator"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux lockdep가 lock dependency와 acquisition-order cycle을 검증하는 방식을 확인한다."
    displayOrder: 2
---
# 교착 예방(Deadlock Prevention)

교착 예방은 교착 상태가 발생한 뒤 찾아내는 방식이 아니라, **자원 요청 규칙 자체를 제한해 코프먼 조건 중 적어도 하나가 성립하지 못하도록 만드는 전략**이다.

대표적인 방법이 락 순서(lock ordering)다. 모든 락에 전역 순서를 두고 항상 같은 방향으로만 획득하도록 하면 순환 대기를 구조적으로 막을 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "전역 락 획득 순서 규칙으로 순환 대기를 예방한다",
  "description": "모든 실행 주체가 L1 → L2 → L3의 일관된 전역 순서를 지키면 역방향 대기가 원천적으로 차단되어 교착이 발생하지 않는다.",
  "params": {
    "columns": [
      {
        "title": "허용되는 획득 순서",
        "badge": "안전",
        "tone": "success",
        "summary": "전역 순서 규칙(L1 → L2 → L3)을 오름차순으로 따른다.",
        "items": [
          {
            "label": "획득 경로",
            "value": "L1 → L2 → L3 순서로만 추가 락을 요청한다.",
            "tone": "success"
          },
          {
            "label": "결과",
            "value": "대기 그래프에 사이클이 형성될 수 없다.",
            "tone": "success"
          }
        ]
      },
      {
        "title": "금지되는 획득 순서",
        "badge": "규칙 위반",
        "tone": "danger",
        "summary": "이미 높은 순서의 락을 보유한 채 낮은 순서의 락을 요청한다.",
        "items": [
          {
            "label": "위반 경로",
            "value": "L2를 보유한 상태에서 L1을 요청한다(L2 → L1).",
            "tone": "danger"
          },
          {
            "label": "위험",
            "value": "다른 스레드의 L1 → L2 경로와 맞물려 순환 대기를 유발한다.",
            "tone": "warning"
          }
        ]
      }
    ]
  }
}
```

### 어떤 조건을 깨느냐에 따라 비용이 달라진다

| 깨는 조건 | 가능한 접근 | 대표적인 대가 |
| --- | --- | --- |
| 보유 및 대기 | 필요한 자원을 미리 함께 획득 | 아직 쓰지 않는 자원까지 오래 점유할 수 있음 |
| 비선점 | 안전하게 되돌릴 수 있는 자원을 회수 | 되돌리거나 재시도할 수 있는 자원에만 현실적 |
| 순환 대기 | 전역 획득 순서를 강제 | 모든 획득 경로가 같은 순서를 지켜야 함 |

상호 배제는 쓰기 가능한 공유 상태처럼 본질적으로 배타성이 필요한 경우 제거하기 어렵다. 따라서 어떤 조건을 깨는 것이 가능한지는 자원의 성질과 복구 가능성에 따라 달라진다.

### 시간 초과는 예방과 다르다

락 획득 시간 초과는 영원히 기다리는 실행 흐름을 실패 경로로 보낼 수 있지만, 잘못된 획득 순서 자체를 없애지는 않는다. `L1 → L2`와 `L2 → L1`이 모두 허용된다면 순환 의존 가능성은 여전히 남아 있다.

교착 예방의 핵심은 **교착 상태가 생겼을 때 빠져나오는 것이 아니라, 자원 획득 규칙을 설계할 때 필요한 조건 하나를 구조적으로 불가능하게 만드는 것**이다.
