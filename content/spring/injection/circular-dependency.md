---
kind: concept
contentKey: spring.core.injection.circular-dependency
topicContentKey: spring.core.injection
slug: circular-dependency
title: "순환 의존성"
summary: "A를 만들려면 B가 필요하고 B를 만들려면 다시 A가 필요한 객체 그래프가 왜 완성되지 않는지 이해하고 책임 재분리로 순환을 끊는다"
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html#beans-constructor-injection"
    title: "Spring Framework Reference: Constructor-based Dependency Injection"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "생성자 순환 의존성이 해결할 수 없는 상황이 되는 공식 설명 확인"
---
# 순환 의존성

두 서비스가 서로를 생성자로 요구하면 컨테이너는 어느 객체도 먼저 완성할 수 없습니다.

```java
class OrderService {
    OrderService(PaymentService paymentService) { ... }
}

class PaymentService {
    PaymentService(OrderService orderService) { ... }
}
```

객체 생성 순서를 따라가 보면 막히는 이유가 바로 드러납니다.

![생성자 주입 · 객체 그래프가 완성되지 않는 이유](/learning/spring/constructor-cycle.svg)

화살표는 생성·사용에 필요한 의존 방향입니다. 왼쪽은 직접 생성자 주입을 가정한 실패 사례이며, 오른쪽은 책임 분리의 한 가지 예입니다.

생성자 주입에서는 필요한 의존 객체가 객체 생성 전에 모두 준비되어 있어야 하므로 이런 순환을 그대로 완성할 수 없습니다.

### 순환은 종종 책임 경계가 뒤섞였다는 신호다

주문과 결제의 예를 생각해 보면 `OrderService`가 결제를 요청하고 `PaymentService`가 다시 주문 상태를 바꾸기 위해 `OrderService`를 호출하는 구조일 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "책임 경계가 뒤섞인 상호 순환 의존 구조",
  "description": "OrderService와 PaymentService가 서로의 전체 책임을 직접 참조하면 생성 시점과 실행 시점 모두에서 순환 의존이 발생한다.",
  "params": {
    "layers": [
      {
        "id": "order_layer",
        "title": "주문 서비스",
        "tone": "warning",
        "nodes": [
          { "id": "order_svc", "label": "OrderService", "detail": "결제 요청을 위해 PaymentService 참조", "tone": "danger" }
        ]
      },
      {
        "id": "payment_layer",
        "title": "결제 서비스",
        "tone": "warning",
        "nodes": [
          { "id": "payment_svc", "label": "PaymentService", "detail": "주문 상태 변경을 위해 OrderService 역참조", "tone": "danger" }
        ]
      }
    ],
    "flows": [
      { "from": "order_svc", "to": "payment_svc", "label": "결제 요청 의존", "tone": "danger" },
      { "from": "payment_svc", "to": "order_svc", "label": "주문 상태 변경 역의존 (순환)", "tone": "danger" }
    ]
  }
}
```

이때 “Spring 설정을 어떻게 바꾸면 주입되나?”보다 **두 객체가 왜 서로의 전체 책임을 필요로 하는가**를 먼저 봐야 합니다.

한 가지 해결은 더 상위의 애플리케이션 조정 객체로 흐름을 옮기는 것입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "상위 유스케이스 도입으로 단방향 의존성 회복",
  "description": "흐름 조정 책임을 상위 CheckoutUseCase로 끌어올리면 도메인·게이트웨이·리포지토리로 향하는 단방향 그래프가 만들어진다.",
  "params": {
    "layers": [
      {
        "id": "usecase_layer",
        "title": "애플리케이션 조정 계층",
        "tone": "primary",
        "nodes": [
          { "id": "checkout", "label": "CheckoutUseCase", "detail": "주문·결제 전체 흐름을 단일 방향으로 조율", "badge": "Orchestrator", "tone": "primary" }
        ]
      },
      {
        "id": "collab_layer",
        "title": "도메인 및 인프라 협력 객체",
        "tone": "success",
        "nodes": [
          { "id": "order", "label": "Order", "detail": "주문 상태 전이 도메인 규칙", "tone": "success" },
          { "id": "gateway", "label": "PaymentGateway", "detail": "외부 결제 실행 인터페이스", "tone": "neutral" },
          { "id": "repo", "label": "OrderRepository", "detail": "주문 영속성 저장·조회", "tone": "neutral" }
        ]
      }
    ],
    "flows": [
      { "from": "checkout", "to": "order", "label": "상태 전이 위임", "tone": "primary" },
      { "from": "checkout", "to": "gateway", "label": "결제 실행", "tone": "primary" },
      { "from": "checkout", "to": "repo", "label": "주문 저장", "tone": "primary" }
    ]
  }
}
```

또는 `PaymentService`가 `OrderService` 전체가 아니라 더 작은 인터페이스나 이벤트 발행 기능만 필요할 수도 있습니다.

### setter·`@Lazy`로 순환을 숨기면 설계 문제가 사라지지 않는다

일부 주입 방식이나 `@Lazy` proxy를 사용하면 객체 생성 순환을 우회할 수 있는 경우가 있습니다. 하지만 객체 A와 B가 실행 중에도 서로 호출하는 책임 순환은 그대로 남을 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "생명주기 우회 후 남는 런타임 상호 호출 순환",
  "description": "setter나 @Lazy로 빈 생성 순환만 우회해도 실행 시점에 두 객체가 서로를 반복 호출하는 책임 순환은 그대로 남는다.",
  "params": {
    "participants": [
      { "id": "svcA", "label": "Service A", "role": "호출자/피호출자", "tone": "warning" },
      { "id": "svcB", "label": "Service B", "role": "호출자/피호출자", "tone": "warning" }
    ],
    "steps": [
      {
        "from": "svcA",
        "to": "svcB",
        "label": "B.method() 호출",
        "detail": "A.method() 실행 중 B의 기능에 의존",
        "kind": "request",
        "tone": "warning"
      },
      {
        "from": "svcB",
        "to": "svcA",
        "label": "A.method() 재호출",
        "detail": "B.method()가 다시 A의 상태를 갱신하기 위해 역호출",
        "kind": "request",
        "tone": "danger"
      },
      {
        "from": "svcA",
        "to": "svcB",
        "label": "B.method() 무한 재귀 반복",
        "detail": "스택 오버플로, 트랜잭션 경계 혼란, 상태 불일치 위험",
        "kind": "request",
        "tone": "danger"
      }
    ]
  }
}
```

이는 무한 재귀 호출, 트랜잭션 경계 혼란, 상태 전이 순서 문제로 이어질 수 있습니다. 따라서 기술적인 우회 방법을 적용하기 전에 순환이 **정말 생명주기 때문에 필요한 관계인지, 책임 설계 문제인지** 구분해야 합니다.

### 이벤트를 쓰면 무조건 해결되는 것도 아니다

순환 의존성을 끊으려고 모든 직접 호출을 이벤트로 바꾸면 실행 순서와 실패가 더 숨겨질 수 있습니다. 한 트랜잭션 안에서 즉시 보장해야 하는 상태 전이를 비동기로 바꾸면 새로운 일관성 문제가 생깁니다. 이벤트는 실제로 생산자와 소비자를 분리할 의미가 있을 때 사용해야 합니다.

### 순환을 리뷰할 때 묻는 질문

- A가 B의 어떤 작은 능력만 필요한가, B 전체 서비스가 필요한가?
- 기능 흐름 조정을 더 상위 객체가 맡을 수 있는가?
- 도메인 상태 전이를 서비스끼리 왕복 호출하고 있지 않은가?
- lazy/proxy 우회가 시작만 숨기고 실행 중 책임 순환을 남기지 않는가?

생성자 순환 의존성이 빠르게 실패하는 것은 단순한 불편이 아니라 **객체 그래프를 완성할 수 없다는 사실을 조기에 보여 주는 신호**일 수 있습니다.
