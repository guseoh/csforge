---
kind: concept
contentKey: messaging.core.delivery.ordering
topicContentKey: messaging.core.delivery
slug: ordering
title: "메시지 순서와 병렬 처리"
summary: "파티션 안의 레코드 순서와 실제 컨슈머 작업 완료 순서를 구분하고, 업무 키별 순서를 지키면서 처리량을 확보하는 방법을 판단한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://kafka.apache.org/intro/"
    title: "Apache Kafka Documentation: Introduction"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "이벤트·메시지 용어와 키 기반 파티셔닝, 토픽 보존·소비자 분리의 기본 동작을 확인한다."
    displayOrder: 1
    relationNote: "같은 키의 이벤트를 같은 파티션에 쓰고 파티션 안에 기록된 순서로 읽는 보장 확인"
  - url: "https://engineering.linecorp.com/ko/blog/decaton-case-studies"
    title: "LINE Engineering: Kafka를 이용한 작업 큐 라이브러리 'Decaton' 활용 사례"
    referenceType: COMPANY_TECH_BLOG
    language: ko
    depth: section
    recommendation: "Kafka 작업 큐에서 재시도·지연 처리·파티션 병렬 작업을 구성한 적용 사례를 확인한다."
    displayOrder: 2
    relationNote: "메시지 키로 순서를 유지하면서 작업 큐를 분할하는 실제 처리 모델 확인"
---
# 메시지 순서와 병렬 처리

주문 하나에 `Placed → Paid → Shipped` 순서가 필요하더라도 토픽 전체의 모든 메시지를 직렬 처리할 필요는 없습니다. 먼저 **어떤 업무 단위 안에서만 순서가 필요한지**를 찾습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "주문 단위별 독립적인 상태 전이 순서",
  "description": "같은 주문 안에서는 상태 전이 순서가 유지되어야 하지만 서로 다른 주문은 독립적으로 병렬 처리할 수 있습니다.",
  "params": {
    "columns": [
      {
        "title": "order-7",
        "badge": "정상 배송 흐름",
        "tone": "primary",
        "summary": "order-7 내부 이벤트는 Placed → Paid → Shipped 순서를 유지합니다.",
        "items": [
          { "label": "1단계", "value": "Placed (주문 생성)", "tone": "neutral" },
          { "label": "2단계", "value": "Paid (결제 완료)", "tone": "primary" },
          { "label": "3단계", "value": "Shipped (배송 시작)", "tone": "success" }
        ]
      },
      {
        "title": "order-8",
        "badge": "취소 흐름",
        "tone": "warning",
        "summary": "order-8은 order-7과 무관하게 Placed → Cancelled 순서만 보장하면 됩니다.",
        "items": [
          { "label": "1단계", "value": "Placed (주문 생성)", "tone": "neutral" },
          { "label": "2단계", "value": "Cancelled (주문 취소)", "tone": "danger" }
        ]
      }
    ]
  }
}
```

`orderId`처럼 같은 업무 단위를 한 파티션에 모으면 그 파티션에 추가된 레코드 순서를 이용할 수 있습니다. 다른 주문끼리는 서로 다른 파티션에서 병렬로 처리할 수 있습니다.

같은 키는 같은 파티션을 선택하는 데 쓰일 뿐, 서로 다른 프로듀서 인스턴스가 보낸 이벤트를 업무상 발생 순서대로 재정렬하지 않습니다. 여러 프로듀서가 같은 업무 단위를 갱신한다면 버전이나 순번(sequence)으로 순서를 판단하고, 프로듀서·릴레이가 그 순서를 지키거나 컨슈머가 역순 적용을 거부하는 경계가 필요합니다.

### 파티션 순서와 완료 순서는 다르다

컨슈머가 파티션에서 `Placed`, `Paid`를 순서대로 읽어도 각각을 별도 작업자에게 넘기면 실제 완료 순서는 뒤집힐 수 있습니다.

![파티션 읽기 순서와 업무 완료 순서](/learning/messaging-async/poll-vs-effect-order.svg)

두 작업을 독립적으로 실행하고 적용 시 순서 검증이 없는 경우입니다. 같은 파티션의 읽기 순서가 외부 효과 완료 순서까지 보장하지 않습니다.

따라서 순서가 중요한 키는 컨슈머 내부에서도 처리 순서를 보존해야 합니다. 파티션 단위로 직렬 처리하거나, 키별 대기열을 두거나, 이벤트 버전·순번을 확인해 예상하지 않은 역순 적용을 거부할 수 있습니다.

### 강한 순서는 처리량 비용을 가진다

모든 메시지를 한 파티션에 넣으면 순서를 설명하기는 쉽지만 동시에 처리할 수 있는 범위가 크게 줄어듭니다. 반대로 파티션과 작업자를 많이 늘리면 처리량은 높아질 수 있지만 순서 경계와 핫 파티션을 더 신중하게 관리해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "전역 순서 vs 키별 순서 트레이드오프",
  "description": "순서 보장 범위를 전체 토픽으로 넓힐수록 병렬성이 줄어들고, 키 단위로 좁히면 애그리게이트 간 병렬 처리가 가능합니다.",
  "params": {
    "columns": [
      {
        "title": "강한 전역 순서",
        "badge": "단일 파티션",
        "tone": "warning",
        "summary": "모든 메시지를 한 줄로 세워 순서 모델은 단순하지만 확장성이 제한됩니다.",
        "items": [
          { "label": "순서 보장", "value": "단순한 전역 ordering", "tone": "primary" },
          { "label": "병렬 처리", "value": "낮은 parallelism (직렬 병목)", "tone": "danger" }
        ]
      },
      {
        "title": "key별 순서",
        "badge": "파티션 분산",
        "tone": "success",
        "summary": "업무 키 단위로 순서를 유지하면서 서로 다른 키는 동시에 처리합니다.",
        "items": [
          { "label": "순서 보장", "value": "aggregate 내부 ordering 유지", "tone": "primary" },
          { "label": "병렬 처리", "value": "aggregate 사이 parallelism 가능", "tone": "success" }
        ]
      }
    ]
  }
}
```

업무에서 필요한 것은 대부분 “모든 이벤트의 전역 순서”가 아니라 특정 업무 단위의 상태 전이가 역전되지 않는 것입니다.

메시지 순서를 설계할 때는 브로커의 파티션 순서만 확인하지 말고 **프로듀서 라우팅, 컨슈머 내부 병렬 처리, 실제 외부 효과 완료 순서까지 하나의 시간 흐름으로 연결**해야 합니다.
