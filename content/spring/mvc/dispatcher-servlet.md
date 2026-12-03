---
kind: concept
contentKey: spring.core.mvc.dispatcher-servlet
topicContentKey: spring.core.mvc
slug: dispatcher-servlet
title: "DispatcherServlet 진입"
summary: "Servlet 컨테이너가 받은 HTTP 요청이 Spring MVC의 front controller인 DispatcherServlet을 거쳐 HandlerMapping과 HandlerAdapter를 통해 Controller 메서드로 전달되는 흐름을 이해한다"
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html"
    title: "Spring Framework Reference: DispatcherServlet"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "DispatcherServlet의 front controller 역할과 MVC 요청 처리 흐름 확인"
---
# DispatcherServlet 진입

브라우저가 `/orders/10`으로 요청을 보냈다고 해서 Spring이 URL 문자열을 곧바로 Controller 메서드와 연결하는 것은 아닙니다. Servlet 기반 Spring MVC에서는 요청이 먼저 Servlet 컨테이너에 들어오고 Spring이 등록한 **front controller인 `DispatcherServlet`**이 MVC 처리의 중심점이 됩니다.

![DispatcherServlet · 요청 위임과 반환값 처리](/learning/spring/mvc-dispatch-sequence.svg)

정상적인 동기 REST 요청을 단순화한 시퀀스입니다. 메시지 변환 등 반환값 처리는 Controller 호출 후에 수행하며, 매핑·인자 해석·호출 중 예외는 별도로 처리될 수 있습니다.

정상 경로에서는 **Controller 호출 후에 반환값을 처리**합니다. 반면 예외는 매핑부터 인자 변환, Controller 실행 등 여러 단계에서 발생할 수 있고, `DispatcherServlet`은 처리 가능한 예외를 `HandlerExceptionResolver`에 위임합니다. 예외 처리기가 문제를 해결하지 못하면 예외가 Servlet 컨테이너까지 전파될 수도 있습니다. 따라서 “예외 처리 → Controller 호출”이라는 하나의 순차 흐름으로 그려서는 안 됩니다.

### HandlerMapping과 HandlerAdapter는 다른 질문에 답한다

`HandlerMapping`은 현재 요청 경로, HTTP 메서드, mapping 조건 등을 보고 적합한 handler를 찾습니다.

```java
@GetMapping("/orders/{id}")
OrderResponse getOrder(@PathVariable long id) { ... }
```

여기까지는 “이 요청을 어떤 메서드가 처리해야 하는가?”라는 문제입니다.

그 다음 `HandlerAdapter`는 선택된 handler를 **실제로 호출 가능한 방식으로 실행**합니다. annotation 기반 Controller의 메서드 매개변수를 준비하고 반환값을 처리하는 과정이 이 계층과 이어집니다.

### Controller 호출 전에도 여러 단계가 있다

`@PathVariable`, `@RequestHeader`, 현재 사용자 정보 같은 값이 그냥 Java 메서드에 들어오는 것이 아닙니다. `HandlerMethodArgumentResolver`가 매개변수에 맞는 값을 만들고, `@RequestBody`는 `HttpMessageConverter`를 통해 HTTP 본문을 Java 객체로 읽을 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "POST /orders 요청의 Controller 호출 전 처리 단계",
  "description": "DispatcherServlet은 HandlerMapping으로 대상 메서드를 찾고, HandlerAdapter가 ArgumentResolver와 MessageConverter로 인자를 완성한 뒤 Controller를 호출한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "req",
        "label": "POST /orders (JSON)",
        "detail": "Content-Type: application/json 헤더와 본문을 포함한 HTTP 요청 수신",
        "badge": "HTTP",
        "tone": "neutral"
      },
      {
        "id": "dispatcher",
        "label": "DispatcherServlet",
        "detail": "Spring MVC front controller로서 전체 요청 처리 조율",
        "badge": "Front",
        "tone": "primary"
      },
      {
        "id": "mapping",
        "label": "HandlerMapping",
        "detail": "요청 경로·메서드 조건으로 OrderController#create 탐색",
        "badge": "매핑",
        "tone": "neutral"
      },
      {
        "id": "adapter",
        "label": "HandlerAdapter (인자 준비)",
        "detail": "메서드 호출 전 매개변수 타입과 annotation에 따라 값 생성",
        "badge": "실행 준비",
        "tone": "warning",
        "branches": [
          {
            "label": "ArgumentResolver",
            "condition": "header·path·session",
            "detail": "경로 변수, 헤더, 인증 주체 등 컨텍스트 값 해석",
            "tone": "primary"
          },
          {
            "label": "MessageConverter",
            "condition": "@RequestBody",
            "detail": "JSON 본문을 CreateOrderRequest 객체로 역직렬화",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "controller",
        "label": "Controller 메서드 호출",
        "detail": "준비된 인자를 전달해 실제 핸들러 메서드 본문 실행",
        "badge": "Handler",
        "tone": "success"
      }
    ]
  }
}
```

그래서 바인딩이나 JSON 파싱 오류는 Controller 메서드 본문이 실행되기 전에 발생할 수 있습니다.

### Filter와 DispatcherServlet의 위치를 구분한다

Spring Security filter chain 같은 Servlet Filter는 보통 `DispatcherServlet`보다 앞쪽에서 요청을 감쌉니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Servlet Filter와 DispatcherServlet의 실행 위치",
  "description": "Servlet Filter와 Spring Security filter chain은 DispatcherServlet 앞단에 위치하므로 인증·차단 실패 시 Controller에 도달하지 않는다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "container",
        "label": "Servlet 컨테이너",
        "detail": "Tomcat 등 웹 서버가 HTTP 요청을 수신해 Servlet 파이프라인 시작",
        "badge": "Server",
        "tone": "neutral"
      },
      {
        "id": "filter",
        "label": "Servlet Filter / Spring Security",
        "detail": "DispatcherServlet 이전 단계에서 인증·인가·인코딩·CORS 필터 실행",
        "badge": "Filter Chain",
        "tone": "warning"
      },
      {
        "id": "dispatcher",
        "label": "DispatcherServlet",
        "detail": "필터를 통과한 요청을 MVC HandlerMapping·HandlerAdapter로 위임",
        "badge": "Spring MVC",
        "tone": "primary"
      },
      {
        "id": "controller",
        "label": "Controller",
        "detail": "매핑과 인자 해석까지 통과한 요청만 최종 핸들러에 도달",
        "badge": "Endpoint",
        "tone": "success"
      }
    ]
  }
}
```

인증이 Filter 단계에서 실패하면 Controller breakpoint에 도달하지 않는 것이 정상일 수 있습니다. 반대로 Controller mapping 문제라면 Security를 통과한 뒤 DispatcherServlet 단계에서 404·405 같은 결과가 날 수 있습니다.

### 404 하나도 원인이 여러 곳이다

| 관측                                              | 먼저 볼 위치                      |
| ------------------------------------------------- | --------------------------------- |
| 요청 자체가 다른 서버·포트로 감                   | reverse proxy·네트워크·설정       |
| Security에서 차단됨                               | Filter chain                      |
| 경로에 맞는 handler가 없음                        | HandlerMapping                    |
| handler는 찾았지만 HTTP 메서드·미디어 타입이 다름 | mapping·HandlerAdapter 조건       |
| Controller 내부에서 자원을 찾지 못함              | 애플리케이션·도메인 예외          |

“Spring MVC가 요청을 Controller로 보낸다”는 문장만 외우면 이런 차이가 보이지 않습니다. `DispatcherServlet`은 모든 업무 로직을 직접 처리하는 곳이 아니라 **MVC 구성요소를 조정하는 front controller**입니다.
