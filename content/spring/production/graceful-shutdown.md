---
kind: concept
contentKey: spring.core.production.graceful-shutdown
topicContentKey: spring.core.production
slug: graceful-shutdown
title: "정상 종료(graceful shutdown)와 종료 순서"
summary: "배포·종료 시 새 요청 유입을 줄이고 진행 중 작업에 제한된 완료 시간을 주며 connection·executor·외부 자원을 순서 있게 정리하는 이유를 이해한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html"
    title: "Spring Boot Reference: Graceful Shutdown"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: embedded web server graceful shutdown 동작과 timeout 설정 확인
---
# 정상 종료(graceful shutdown)와 종료 순서

배포할 때 이전 프로세스를 즉시 죽여도 다음 프로세스가 바로 올라오면 괜찮다고 생각하기 쉽습니다. 하지만 기존 프로세스가 결제 요청을 처리 중이거나 큰 파일을 저장 중이었다면 종료 시점에 connection이 끊기면서 사용자는 실패를 보게 됩니다. Graceful shutdown은 “절대로 요청을 잃지 않는다”는 기능이 아니라 **종료 과정에서 새 작업은 줄이고 이미 시작한 작업에는 제한된 완료 기회를 주는 정책**입니다.

### 종료 시점에는 상태가 바뀐다

개념적으로는 다음 순서를 생각할 수 있습니다.

![정상 종료 · 신규 요청 차단과 진행 중 작업](/learning/spring/shutdown-drain-timeline.svg)

Spring Boot의 정상 종료는 서버·수명주기 설정에 따라 신규 요청을 중단하고 기존 요청에 제한된 시간을 부여합니다. 모든 외부 효과나 진행 중 작업이 완료된다는 보장은 없습니다.

중요한 점은 **영원히 기다릴 수는 없다는 것**입니다. 오래 걸리는 요청이나 멈춘 외부 API 호출 때문에 종료가 무한정 지연되면 배포 시스템이 강제 종료할 수 있습니다. 그래서 graceful shutdown에는 timeout이 함께 필요합니다.

### 트랜잭션이 있다고 요청 재실행까지 안전한 것은 아니다

주문 요청이 DB commit 직후 응답을 보내기 전에 프로세스가 종료되었다고 해 봅시다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "DB 커밋 직후 프로세스 종료로 인한 불확실한 실패",
  "description": "DB 커밋이 완료된 직후 응답 전송 전에 서버 프로세스가 종료되면 클라이언트는 타임아웃을 받고 재시도할 수 있어 멱등성이 별도로 필요하다.",
  "params": {
    "participants": [
      { "id": "client", "label": "Client", "role": "호출자", "tone": "neutral" },
      { "id": "server", "label": "Server", "role": "애플리케이션", "tone": "primary" },
      { "id": "db", "label": "Database", "role": "영속성 저장소", "tone": "success" }
    ],
    "steps": [
      {
        "from": "client",
        "to": "server",
        "label": "POST /orders",
        "detail": "클라이언트가 주문 생성 요청 전송",
        "kind": "request",
        "tone": "primary"
      },
      {
        "from": "server",
        "to": "db",
        "label": "INSERT / COMMIT",
        "detail": "서버가 DB 트랜잭션 커밋 수행",
        "kind": "request",
        "tone": "primary"
      },
      {
        "from": "db",
        "to": "server",
        "label": "OK (커밋 완료)",
        "detail": "주문 레코드가 DB에 영구 반영됨",
        "kind": "response",
        "tone": "success"
      },
      {
        "from": "server",
        "to": "server",
        "label": "응답 직전 프로세스 종료",
        "detail": "HTTP 응답을 내려보내기 전에 서버 프로세스가 중단됨",
        "kind": "self",
        "tone": "danger"
      },
      {
        "from": "server",
        "to": "client",
        "label": "연결 끊김 / Timeout",
        "detail": "클라이언트는 성공 여부를 몰라 재시도할 수 있음 (중복 주문 위험)",
        "kind": "response",
        "tone": "danger"
      }
    ]
  }
}
```

클라이언트는 결과를 모르기 때문에 재시도할 수 있습니다. 이미 DB에는 주문이 존재하므로 **graceful shutdown과 멱등성은 다른 문제**입니다. 종료를 부드럽게 해도 네트워크 단절과 “결과를 모르는 실패”는 완전히 제거할 수 없습니다.

### 백그라운드 작업도 종료 정책이 필요하다

웹 요청만 기다리고 scheduler나 custom `ExecutorService`를 즉시 종료하면 백그라운드 작업이 중간에 끊길 수 있습니다. 반대로 모든 백그라운드 작업을 끝까지 기다리면 종료 시간이 너무 길어질 수 있습니다. 작업 특성에 따라 다음을 나눕니다.

| 작업                                | 종료 시 판단                                  |
| ----------------------------------- | --------------------------------------------- |
| 짧은 HTTP 요청                      | 제한 시간 내 완료 대기                        |
| 재실행 가능한 batch chunk           | checkpoint 후 종료 가능                       |
| 외부로 이미 side effect를 보낸 작업 | 멱등성/상태 기록 필요                         |
| 긴 비동기 작업                      | durable queue나 작업 상태 기반 재개 검토      |

### readiness와 liveness를 혼동하지 않는다

종료 직전에 프로세스 자체는 살아 있지만 **새 트래픽을 받을 준비는 끝난 상태**일 수 있습니다. 이때 readiness를 먼저 내려 load balancer가 새 요청을 보내지 않게 하고, 기존 요청을 drain한 뒤 종료하는 패턴을 사용합니다. liveness는 프로세스가 살아 있는지에 더 가까운 질문이므로 역할이 다릅니다.

Graceful shutdown의 핵심은 종료 시간을 예쁘게 만드는 것이 아닙니다. **새 요청 유입, 진행 중 요청, 백그라운드 작업, DB/외부 부수 효과의 상태를 구분하고 어디까지 기다리고 어디부터 재시도·복구할지를 정하는 것**입니다.
