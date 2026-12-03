---
kind: concept
contentKey: backend.core.external.circuit-fallback
topicContentKey: backend.core.external
slug: circuit-fallback
title: "Circuit Breaker와 대체 처리"
summary: "반복되는 원격 실패가 local 자원을 계속 소모할 때 circuit breaker가 호출 허용 상태를 바꾸는 원리와 timeout·bulkhead·fallback의 서로 다른 책임을 구분한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://resilience4j.readme.io/docs/circuitbreaker"
    title: "Resilience4j Documentation: CircuitBreaker"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "CLOSED/OPEN/HALF_OPEN 상태와 failure/slow-call window 동작 확인"
  - url: "https://www.rfc-editor.org/rfc/rfc9110"
    title: "RFC 9110 HTTP Semantics"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "fallback response를 설계할 때 HTTP representation과 status 의미 확인"
  - url: "https://resilience4j.readme.io/docs/bulkhead"
    title: "Resilience4j Documentation: Bulkhead"
    referenceType: OFFICIAL
    language: en
    displayOrder: 3
    relationNote: "bounded concurrency와 resource isolation 경계 확인"
---
# Circuit Breaker와 대체 처리

외부 서비스가 계속 timeout이나 5xx를 반환하는데 모든 사용자 요청이 같은 dependency를 계속 호출하면 실패 자체보다 **기다리는 local thread·connection과 원격 부하가 함께 누적되는 문제**가 커질 수 있습니다. Circuit breaker는 이런 반복 실패를 관찰해 일정 조건에서 호출을 빠르게 거절하고, 이후 제한된 호출로 복구 여부를 확인하는 패턴입니다.

![Circuit Breaker · 호출 허용 상태](/learning/backend-engineering/circuit-breaker-states.svg)

최소 표본 수, 실패·느린 호출 임계치, HALF_OPEN 시험 호출 수는 설정에 의존합니다. 대기 후 상태 전환을 실제 호출이 촉발할지 자동으로 전환할지도 설정에 따릅니다.

Resilience4j 같은 구현에서는 최소 표본 수, sliding window, failure rate, slow-call rate, HALF_OPEN에서 허용할 호출 수가 설정에 따라 달라집니다. 따라서 "한 번 실패하면 OPEN", "probe 한 번 성공하면 CLOSED" 같은 규칙으로 일반화하지 않습니다.

### Circuit breaker는 timeout을 대신하지 않는다

Breaker가 `CLOSED` 상태라면 실제 remote 호출은 여전히 실행됩니다. 한 호출이 얼마나 오래 기다릴지는 timeout/deadline이 제한해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "Timeout과 Circuit Breaker의 책임 비교",
  "description": "Timeout은 단일 호출의 대기 시간 상한을, Circuit Breaker는 최근 실패 상태에 따라 새 호출 허용 여부를 결정합니다.",
  "params": {
    "columns": [
      {
        "title": "Timeout",
        "badge": "단일 호출 시간 제한",
        "tone": "primary",
        "summary": "하나의 원격 호출이 얼마나 오래 기다릴 수 있는지 상한을 제한합니다.",
        "items": [
          { "label": "주요 역할", "value": "한 호출이 기다릴 수 있는 최대 시간 통제", "tone": "primary" },
          { "label": "필요 시점", "value": "Breaker가 CLOSED 상태일 때도 항상 필요", "tone": "warning" }
        ]
      },
      {
        "title": "Circuit Breaker",
        "badge": "호출 허용 여부 제어",
        "tone": "warning",
        "summary": "최근 실패율을 기준으로 원격 의존성으로 새 호출을 보낼지 차단할지 판단합니다.",
        "items": [
          { "label": "주요 역할", "value": "장애 중인 대상에 대한 새 호출 빠른 차단", "tone": "warning" },
          { "label": "한계", "value": "이미 실행된 단일 호출의 응답 지연은 막지 못함", "tone": "neutral" }
        ]
      }
    ]
  }
}
```

Timeout이 없는데 breaker만 둔다면 첫 호출들이 매우 오래 매달릴 수 있고, breaker가 OPEN되기 위한 결과 자체도 늦게 쌓일 수 있습니다.

### 동시 실행량을 제한하는 책임도 별개다

Remote가 느릴 때 CLOSED 상태에서 수백 개 요청이 동시에 들어오면 breaker가 아직 열리기 전 local capacity가 소진될 수 있습니다. Bulkhead는 특정 dependency가 사용할 수 있는 **동시 실행량이나 별도 execution resource를 제한**해 다른 작업까지 함께 고갈되는 것을 줄이는 패턴입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "원격 호출 보호 장치 3종의 책임 분리",
  "description": "Circuit Breaker, Bulkhead, Timeout은 서로 대체하는 관계가 아니라 호출 허용·동시 자원·시간 상한을 각기 맡습니다.",
  "params": {
    "columns": [
      {
        "title": "Circuit Breaker",
        "badge": "호출 허용 여부",
        "tone": "warning",
        "items": [
          { "label": "통제 대상", "value": "최근 실패 상태에 따라 새 호출 진입 허용/차단", "tone": "warning" }
        ]
      },
      {
        "title": "Bulkhead",
        "badge": "동시 실행량 격리",
        "tone": "primary",
        "items": [
          { "label": "통제 대상", "value": "특정 의존성이 동시에 점유할 수 있는 capacity 제한", "tone": "primary" }
        ]
      },
      {
        "title": "Timeout",
        "badge": "단일 호출 시간 상한",
        "tone": "danger",
        "items": [
          { "label": "통제 대상", "value": "개별 원격 호출이 대기할 수 있는 최대 시간", "tone": "danger" }
        ]
      }
    ]
  }
}
```

이 세 가지를 항상 모두 도입해야 한다는 뜻은 아닙니다. 실제 장애에서 어떤 자원이 고갈되는지 측정한 뒤 필요한 보호 수단을 선택합니다.

### Fallback은 실패를 성공으로 꾸미는 기능이 아니다

외부 호출에 실패했을 때 대체할 수 있는 결과가 제품 의미상 존재할 때만 fallback이 안전합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "도메인별 Fallback 허용 가능 여부 비교",
  "description": "Fallback은 실패를 성공으로 위장하는 장치가 아니며, 제품 의미상 안전한 대체 결과가 존재할 때만 사용할 수 있습니다.",
  "params": {
    "columns": [
      {
        "title": "추천 서비스 실패",
        "badge": "Fallback 가능",
        "tone": "success",
        "items": [
          { "label": "대체 전략", "value": "최근 캐시된 추천 결과 반환 + stale 표시", "tone": "success" },
          { "label": "판단", "value": "정확성보다 가용성 우선이 허용되는 영역", "tone": "neutral" }
        ]
      },
      {
        "title": "결제 승인 실패",
        "badge": "허용 불가",
        "tone": "danger",
        "items": [
          { "label": "위험한 대체", "value": "실패를 '결제 성공'으로 임의 응답", "tone": "danger" },
          { "label": "판단", "value": "금전·계약 정합성을 깨므로 절대 금지", "tone": "danger" }
        ]
      },
      {
        "title": "재고 조회 실패",
        "badge": "위험",
        "tone": "warning",
        "items": [
          { "label": "위험한 대체", "value": "재고가 충분하다고 임의 추정", "tone": "warning" },
          { "label": "판단", "value": "초과 판매(overselling)로 이어질 위험 높음", "tone": "danger" }
        ]
      }
    ]
  }
}
```

Fallback 결과가 정상 결과보다 오래됐거나 기능이 줄어든 상태라면 그 차이를 사용자나 상위 로직이 알아야 할 수 있습니다. 대체 처리는 availability 숫자를 높이는 것이 목적이 아니라 **제품이 허용한 degraded mode를 명시적으로 제공하는 것**입니다.

### 어떤 실패를 breaker 통계에 포함할지도 정책이다

사용자가 잘못된 요청을 보내 remote가 정상적으로 400을 반환한 경우와, remote가 timeout·connection failure·5xx를 내는 경우는 의미가 다릅니다. 모든 4xx까지 실패율에 넣으면 상대 시스템이 건강한데도 잘못된 사용자 요청 때문에 circuit이 열릴 수 있습니다.

따라서 adapter가 공급자 응답을 먼저 의미 있는 실패로 분류하고, **remote 가용성을 나타내는 실패만 breaker 판단에 포함할지** 명시적으로 정합니다.

Circuit breaker를 도입할 때 가장 먼저 봐야 할 것은 라이브러리 annotation이 아니라 **반복 실패가 실제로 어떤 local capacity와 remote 부하를 증폭시키고 있는가, 그리고 호출 차단·동시성 제한·시간 제한·대체 처리 중 어떤 책임이 필요한가**입니다.
