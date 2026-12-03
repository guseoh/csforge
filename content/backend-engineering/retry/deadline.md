---
kind: concept
contentKey: backend.core.retry.deadline
topicContentKey: backend.core.retry
slug: deadline
title: "Deadline과 Retry Budget"
summary: "유스케이스가 언제까지 완료되어야 의미가 있는지 상위 deadline을 정하고, 개별 timeout·backoff·retry 횟수를 남은 시간 예산 안에 배치한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
- url: https://grpc.io/docs/guides/deadlines/
  title: 'gRPC Documentation: Deadlines'
  referenceType: OFFICIAL
  language: en
  displayOrder: 1
  relationNote: deadline 설정과 하위 RPC propagation에서 elapsed time을 제외한 remaining budget 전달 확인
---
# Deadline과 Retry Budget

개별 외부 호출에 timeout이 있어도 전체 사용자 요청이 언제 끝날지는 자동으로 정해지지 않습니다. 호출 하나당 1초 timeout을 두고 세 번 재시도하면 backoff와 local work까지 포함해 상위 API의 허용 시간을 쉽게 넘길 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "개별 Timeout과 Retry 합산이 상위 SLA를 초과하는 예",
  "description": "호출당 1초 timeout을 최대 3회 시도하고 backoff와 로컬 처리까지 더하면 3.6초 이상이 되어 2초 사용자 SLA를 초과합니다.",
  "params": {
    "rows": [
      {
        "label": "총 소요 시간 구성",
        "annotation": "합계 3.6초+ (사용자 SLA 2초 초과)",
        "cells": [
          { "value": "Attempt 1", "sublabel": "timeout 1s", "span": 2, "tone": "primary" },
          { "value": "Backoff", "sublabel": "200ms", "span": 1, "tone": "neutral" },
          { "value": "Attempt 2", "sublabel": "timeout 1s", "span": 2, "tone": "warning" },
          { "value": "Backoff", "sublabel": "400ms", "span": 1, "tone": "neutral" },
          { "value": "Attempt 3", "sublabel": "timeout 1s", "span": 2, "tone": "danger" },
          { "value": "Local Work", "sublabel": "직렬화·처리", "span": 1, "tone": "danger" }
        ],
        "groups": [
          { "label": "SLA 2초 초과 구간", "start": 2, "span": 4, "tone": "danger" }
        ]
      }
    ]
  }
}
```

Deadline은 **이 유스케이스가 언제까지 완료되어야 결과에 의미가 있는지**를 나타내는 상위 시간 예산입니다.

### 남은 시간을 기준으로 다음 시도를 결정한다

![Deadline · 전체 시간 예산과 다음 시도](/learning/backend-engineering/deadline-budget-timeline.svg)

위 예시는 첫 시도가 timeout된 뒤 재실행이 안전하다는 전제에서 계산한 최대 예산입니다. 실제 첫 시도가 빨리 끝나면 남은 예산은 달라집니다. 2,000ms의 상위 deadline에서 응답 작성 여유를 빼고 하위 timeout을 정합니다.

하위 호출의 timeout이 상위 요청의 남은 시간보다 길면 사용자는 이미 결과를 포기했는데 서버 worker는 계속 기다릴 수 있습니다. gRPC처럼 deadline propagation을 지원하는 시스템에서는 이미 경과한 시간을 제외한 남은 budget을 하위 RPC에 전달할 수 있습니다.

일반 HTTP client에서도 자동 지원 여부와 별개로 같은 원칙을 적용할 수 있습니다. **다음 시도가 남은 시간 안에 실제로 완료될 가능성이 있는지**를 확인하고 retry 여부를 결정합니다.

### Deadline 초과가 remote 작업 취소를 보장하지는 않는다

클라이언트가 더 이상 기다리지 않더라도 상대 시스템은 이미 side effect를 수행했을 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "Client Deadline 초과 시 양쪽 시스템의 상태 차이",
  "description": "클라이언트가 deadline 초과로 대기를 중단하더라도 원격 서버의 작업이 자동으로 취소되지는 않습니다.",
  "params": {
    "columns": [
      {
        "title": "Client (호출자)",
        "badge": "대기 중단",
        "tone": "warning",
        "items": [
          { "label": "발생 이벤트", "value": "overall deadline 초과", "tone": "warning" },
          { "label": "실제 동작", "value": "응답 기다리기를 중단하고 실패/시간초과 반환", "tone": "neutral" }
        ]
      },
      {
        "title": "Remote (원격 서버)",
        "badge": "취소 미보장",
        "tone": "danger",
        "items": [
          { "label": "실제 상태", "value": "이미 요청을 받아 작업을 commit했을 수도 있음", "tone": "danger" },
          { "label": "설계 시사점", "value": "멱등성 키·상태 조회·대사 전략이 함께 필요", "tone": "primary" }
        ]
      }
    ]
  }
}
```

그래서 결제·주문 생성 같은 non-idempotent 작업은 deadline과 별도로 idempotency와 결과 조회·reconciliation 정책이 필요합니다.

### 모든 작업에 같은 deadline을 사용할 필요는 없다

사용자 HTTP 요청은 몇 초 안에 결과가 없으면 가치가 크게 떨어질 수 있지만, nightly batch나 비동기 reconciliation은 훨씬 긴 시간 budget을 가질 수 있습니다. Deadline은 기술 설정 하나가 아니라 **작업의 시간 가치와 자원 점유 허용 범위**를 반영해야 합니다.

### Retry 정책은 deadline 안의 일부다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "Overall Deadline 내부의 시간 예산 배분",
  "description": "Retry 정책은 독립 설정이 아니라 전체 deadline 안에서 로컬 처리, 시도별 timeout, backoff, 최종 응답 여유를 나눠 쓰는 구조입니다.",
  "params": {
    "rows": [
      {
        "label": "Overall Deadline",
        "annotation": "전체 허용 시간 예산",
        "cells": [
          { "value": "Local 처리", "sublabel": "전처리", "span": 1, "tone": "neutral" },
          { "value": "Attempt 1", "sublabel": "timeout", "span": 2, "tone": "primary" },
          { "value": "Backoff", "sublabel": "대기", "span": 1, "tone": "warning" },
          { "value": "Attempt 2", "sublabel": "timeout", "span": 2, "tone": "primary" },
          { "value": "응답 여유", "sublabel": "최종 응답 생성", "span": 1, "tone": "success" }
        ],
        "groups": [
          { "label": "Retry 예산 구간", "start": 1, "span": 3, "tone": "primary" }
        ]
      }
    ]
  }
}
```

`maxAttempts=3`을 먼저 정하고 deadline을 맞추는 것이 아니라, 상위 시간 예산 안에서 몇 번의 시도가 실제로 가능한지 역으로 계산하는 편이 자연스럽습니다.

Deadline을 두는 목적은 모든 요청을 빨리 실패시키는 것이 아니라 **timeout·backoff·retry·fallback이 서로 독립적으로 시간을 소비하지 않도록 하나의 유스케이스 budget 안에 묶는 것**입니다.
