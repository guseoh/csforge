---
kind: concept
contentKey: messaging.core.delivery.at-least-once-idempotency
topicContentKey: messaging.core.delivery
slug: at-least-once-idempotency
title: "전달 보장과 멱등 컨슈머"
summary: "업무 처리 결과와 확정 오프셋의 순서에 따라 유실 또는 중복이 생기는 이유를 이해하고, 최소 1회 전달 환경에서 중복 업무 효과를 막는 멱등 처리를 설계한다."
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://kafka.apache.org/42/javadoc/org/apache/kafka/clients/consumer/KafkaConsumer.html"
    title: "Apache Kafka 4.2 API: KafkaConsumer"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "현재 소비 위치와 확정 오프셋, 컨슈머 그룹별 파티션 할당·재조정 계약을 확인한다."
    displayOrder: 1
    relationNote: "consumer position·committed position과 record reprocessing 경계 확인"
  - url: "https://kafka.apache.org/42/design/design/#message-delivery-semantics"
    title: "Apache Kafka 4.2 Design: Message Delivery Semantics"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "파티션 순서와 at-most-once·at-least-once, Kafka 내부 transaction의 보장 범위를 확인한다."
    displayOrder: 2
    relationNote: "at-most-once·at-least-once와 Kafka exactly-once processing의 적용 범위 확인"
  - url: "https://microservices.io/patterns/data/transactional-outbox.html"
    title: "Microservices.io: Transactional Outbox Pattern"
    referenceType: OTHER
    language: en
    displayOrder: 3
    relationNote: "relay duplicate와 idempotent consumer 필요성 확인"
---
# 전달 보장과 멱등 컨슈머

컨슈머가 메시지를 읽고 DB를 변경할 때 **업무 처리 완료와 오프셋 확정은 별개의 상태**입니다. 어느 쪽을 먼저 확정하느냐에 따라 장애 시 유실 또는 중복이 생길 수 있습니다.

### 처리 위치를 먼저 확정하면 작업을 잃을 수 있다

![전달 보장 · 커밋 순서에 따른 유실과 중복](/learning/messaging-async/delivery-crash-windows.svg)

M42의 오프셋이 42이고 로그가 보존되어 있으며 정상적인 수동 확정 위치에서 재개한다고 가정합니다. at-most-once/at-least-once의 실패 구간을 비교하는 그림이지 모든 장애에서의 절대 보장은 아닙니다.

재시작 시 확정 위치가 M42 뒤를 가리키면 해당 메시지를 다시 읽지 않을 수 있습니다. 이런 선택은 중복을 줄이는 대신 일부 작업이 유실될 수 있는 최대 1회(at-most-once) 성격을 가집니다.

### 업무 처리를 먼저 끝내면 메시지가 다시 올 수 있다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "업무 커밋 후 오프셋 확정 전 장애",
  "description": "컨슈머가 업무 DB 변경을 먼저 커밋한 뒤 오프셋을 확정하기 전에 종료되면 재시작 시 같은 메시지가 다시 전달됩니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "read",
        "label": "메시지 M42 읽음",
        "detail": "컨슈머가 파티션에서 레코드 M42를 가져옵니다.",
        "tone": "primary"
      },
      {
        "id": "db-commit",
        "label": "업무 DB 변경 commit",
        "detail": "주문·결제 등 실제 업무 상태 변경이 DB에 확정됩니다.",
        "tone": "success"
      },
      {
        "id": "crash",
        "label": "프로세스 종료",
        "detail": "오프셋을 브로커에 확정하기 전에 컨슈머가 중단됩니다.",
        "badge": "장애 지점",
        "tone": "danger"
      },
      {
        "id": "no-offset",
        "label": "offset commit 미완료",
        "detail": "재시작 시 이전 확정 위치부터 다시 읽어 M42가 재전달됩니다.",
        "tone": "warning"
      }
    ]
  }
}
```

재시작하면 M42가 다시 전달될 수 있습니다. 최소 1회(at-least-once) 환경에서는 이런 중복을 예외 상황이 아니라 정상적인 실패 모델로 봐야 합니다.

### 중복 전달을 한 번의 업무 효과로 흡수한다

`messageId`나 업무 작업 키를 처리 기록으로 남기면 같은 메시지가 다시 와도 동일한 업무 효과를 반복하지 않게 만들 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "트랜잭션 내 멱등 처리 기록 분기",
  "description": "단일 DB 트랜잭션 안에서 처리 기록 테이블에 messageId를 삽입해 신규 메시지만 업무 상태 변경을 수행합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "begin",
        "label": "트랜잭션 시작 (BEGIN)",
        "detail": "처리 기록과 업무 상태 변경을 하나의 원자적 경계로 묶습니다.",
        "tone": "primary"
      },
      {
        "id": "insert",
        "label": "processed_message INSERT",
        "detail": "messageId 고유 제약으로 중복 수신 여부를 판별합니다.",
        "tone": "primary",
        "branches": [
          {
            "label": "업무 상태 변경 수행",
            "condition": "새 messageId",
            "detail": "최초 처리이므로 업무 테이블을 갱신합니다.",
            "tone": "success"
          },
          {
            "label": "중복 처리로 종료",
            "condition": "이미 존재",
            "detail": "추가 부수 효과 없이 중복 전달을 안전하게 흡수합니다.",
            "tone": "warning"
          }
        ]
      },
      {
        "id": "commit",
        "label": "트랜잭션 확정 (COMMIT)",
        "detail": "처리 기록과 업무 변경이 함께 확정되어 중복 실행을 방지합니다.",
        "tone": "success"
      }
    ]
  }
}
```

처리 기록에는 메시지 또는 논리 작업 식별자에 대한 유일 제약을 두고, 원자적으로 처리 소유권을 확보한 요청만 업무 상태를 바꾸어야 합니다. 단순 사전 조회 후 INSERT는 동시 중복 전달을 안전하게 막지 못합니다. PostgreSQL에서는 `INSERT ... ON CONFLICT DO NOTHING`의 영향받은 행 수를 판단하는 방식이 한 가지 예입니다. 처리 기록과 같은 DB 안의 업무 상태 변경을 하나의 트랜잭션에 넣어야 “처리했다고 기록했지만 실제 상태는 안 바뀐” 틈을 줄일 수 있습니다.

외부 결제나 이메일처럼 로컬 DB 트랜잭션 밖의 외부 효과는 별도 문제입니다. 컨슈머가 중복 메시지를 받지 않는다고 가정하기보다 제공자의 멱등 키(idempotency key)나 결과 조회·대사(reconciliation) 같은 계약이 필요할 수 있습니다.

### Exactly-once라는 표현은 보장 경계를 확인한다

Kafka 트랜잭션을 사용하면 Kafka 입력을 처리해 Kafka 출력을 쓰는 흐름에서 출력 레코드와 소비한 오프셋을 같은 Kafka 트랜잭션으로 묶는 구성이 가능합니다. 출력을 읽는 다운스트림 컨슈머는 `isolation.level=read_committed`로 중단된 트랜잭션의 출력을 제외해야 하며, 재처리·오프셋과 transactional producer의 수명도 올바르게 관리해야 합니다. 하지만 그 트랜잭션에 PostgreSQL, 결제 API, 이메일 시스템이 자동으로 참여하는 것은 아닙니다.

![Kafka 트랜잭션 · 출력과 오프셋의 원자적 확정](/learning/messaging-async/kafka-transaction-output-offset.svg)

연속 오프셋 42를 처리하고 43을 다음 위치로 확정하는 예입니다. 트랜잭션이 abort되면 중단된 출력은 read_committed 소비자에게 노출되지 않으며 확정 위치 변경도 적용되지 않습니다.

따라서 exactly-once는 “전체 시스템에서 모든 업무 효과가 물리적으로 한 번만 실행된다”는 문장이 아니라 **어느 자원과 트랜잭션 경계 안에서 중복을 제거하는지**를 구체적으로 설명해야 합니다.
