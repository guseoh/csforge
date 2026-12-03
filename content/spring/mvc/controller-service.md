---
kind: concept
contentKey: spring.core.mvc.controller-service
topicContentKey: spring.core.mvc
slug: controller-service
title: "Controller와 애플리케이션 서비스"
summary: "Controller는 HTTP 입출력 계약을 다루고 애플리케이션 서비스는 기능 흐름 조정과 트랜잭션 경계를 담당하도록 책임을 나누는 이유를 이해한다"
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html"
    title: "Spring Framework Reference: Annotated Controllers"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "Spring MVC annotation 기반 Controller의 요청 매핑·인자·반환 계약 확인"
---
# Controller와 애플리케이션 서비스

Controller는 HTTP 요청이 애플리케이션으로 들어오는 경계입니다. 따라서 URI, 경로 변수, query parameter, header, body를 읽고 HTTP 상태 코드와 응답 표현을 만드는 책임은 자연스럽습니다. 문제가 생기는 지점은 Controller가 **영속성 처리, 트랜잭션 조정, 도메인 상태 전이까지 모두 직접 수행하기 시작할 때**입니다.

```java
@PostMapping("/orders")
ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request) {
    Order order = new Order();
    order.setStatus("CREATED");
    orderRepository.save(order);
    paymentClient.charge(request.card());
    return ResponseEntity.ok(...);
}
```

이 메서드는 HTTP 요청 해석뿐 아니라 도메인 객체 생성, 저장, 외부 결제 호출까지 소유합니다. 나중에 스케줄러나 배치가 같은 주문 생성 기능을 실행하려면 Controller 안의 코드를 재사용하기 어려워집니다.

### HTTP 경계와 기능 실행 경계를 분리한다

```java
@RestController
class OrderController {
    private final PlaceOrderService service;

    @PostMapping("/orders")
    ResponseEntity<OrderResponse> create(@Valid @RequestBody CreateOrderRequest request) {
        PlaceOrderResult result = service.place(request.toCommand());
        return ResponseEntity
                .created(URI.create("/orders/" + result.orderId()))
                .body(OrderResponse.from(result));
    }
}
```

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "HTTP 경계에서 도메인 동작으로 이어지는 책임 흐름",
  "description": "Controller는 HTTP 파싱·검증·변환을 맡고, 애플리케이션 서비스는 Command를 받아 유스케이스 흐름과 도메인 협력을 조율한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "http",
        "label": "HTTP 요청 진입",
        "detail": "URI, 경로 변수, 헤더, JSON 본문 수신 및 요청 형태 검증",
        "badge": "HTTP",
        "tone": "neutral"
      },
      {
        "id": "controller",
        "label": "Controller",
        "detail": "요청 DTO를 Command로 변환하고 응답 상태 코드·DTO 구성",
        "badge": "API 경계",
        "tone": "primary"
      },
      {
        "id": "service",
        "label": "애플리케이션 서비스",
        "detail": "트랜잭션 경계, Repository·외부 경계 협력 및 흐름 조정",
        "badge": "Use Case",
        "tone": "primary"
      },
      {
        "id": "domain",
        "label": "도메인 동작",
        "detail": "Entity와 값 객체가 핵심 상태 전이와 불변식을 직접 수행",
        "badge": "Domain",
        "tone": "success"
      }
    ]
  }
}
```

이제 Controller는 HTTP 표현을 애플리케이션 명령과 결과로 변환하고, 애플리케이션 서비스는 기능 실행 흐름을 담당합니다.

### 검증도 어느 경계의 규칙인지 나눈다

`@NotBlank email`, JSON 형식, page size 상한처럼 **외부 요청 모양**에 가까운 검증은 요청 DTO나 Controller 경계에서 처리할 수 있습니다. 반면 “이미 취소된 주문은 결제할 수 없다” 같은 불변식은 요청이 REST인지 배치인지와 무관하므로 도메인·애플리케이션 경계에서 보호해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "계층별 검증 책임 분리",
  "description": "요청 형식, 권한, 도메인 불변식, 데이터 무결성 제약은 각각 가장 자연스러운 경계에서 검증해야 변경 이유가 섞이지 않는다.",
  "params": {
    "layers": [
      {
        "id": "api_layer",
        "title": "API 검증 경계",
        "tone": "primary",
        "nodes": [
          { "id": "api_val", "label": "HTTP 형식 오류 검증", "detail": "@NotBlank, JSON 구조, page size 상한 등 외부 요청 형태 검사", "badge": "Controller" }
        ]
      },
      {
        "id": "app_layer",
        "title": "Security · 애플리케이션 경계",
        "tone": "warning",
        "nodes": [
          { "id": "auth_val", "label": "현재 사용자의 권한 검증", "detail": "요청 주체가 해당 기능·리소스에 접근 가능한지 인가 확인", "badge": "Security" }
        ]
      },
      {
        "id": "domain_layer",
        "title": "도메인 경계",
        "tone": "success",
        "nodes": [
          { "id": "dom_val", "label": "주문 상태 전이 규칙 검증", "detail": "취소된 주문 결제 금지 등 채널과 무관한 핵심 불변식 보호", "badge": "Domain" }
        ]
      },
      {
        "id": "db_layer",
        "title": "데이터베이스 경계",
        "tone": "neutral",
        "nodes": [
          { "id": "db_val", "label": "UNIQUE · FK 제약 검증", "detail": "동시성 환경에서도 최종 데이터 무결성을 스키마 제약으로 보장", "badge": "DB" }
        ]
      }
    ],
    "flows": [
      { "from": "api_val", "to": "auth_val", "label": "유효한 요청 전달" },
      { "from": "auth_val", "to": "dom_val", "label": "인가된 명령 실행" },
      { "from": "dom_val", "to": "db_val", "label": "영속성 저장 확정" }
    ]
  }
}
```

### 애플리케이션 서비스가 모든 업무 규칙을 가져야 하는 것도 아니다

계층을 나눈다고 서비스 메서드에 수백 줄의 if문을 옮기면 Controller 비대화가 서비스 비대화로 바뀔 뿐입니다.

```java
@Transactional
public void cancel(OrderId id) {
    Order order = repository.get(id);
    order.cancel(clock.instant()); // 상태 전이 규칙은 도메인이 소유
}
```

애플리케이션 서비스는 트랜잭션 경계, Repository 협력, 외부 시스템 호출 같은 **기능 흐름 조정**을 맡고 Entity와 값 객체가 자신의 불변식을 지키게 할 수 있습니다.

### 경계를 나누는 이유는 재사용보다 변경 이유다

HTTP 상태 코드나 JSON 모양이 바뀌는 이유와 주문 정책이 바뀌는 이유, DB 접근 방식이 바뀌는 이유는 서로 다릅니다. 계층 분리는 클래스 수를 늘리는 규칙이 아니라 **서로 다른 변경 이유를 같은 메서드에서 분리하는 것**입니다.

작은 CRUD라면 Controller→Service→Repository를 기계적으로 세 겹 만들 필요는 없습니다. 하지만 Controller가 영속성·트랜잭션·도메인 객체 생성과 상태 전이를 직접 소유하기 시작한다면 HTTP 경계와 기능 실행 경계가 섞였는지 다시 봐야 합니다.
