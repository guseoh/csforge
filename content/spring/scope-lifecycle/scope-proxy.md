---
kind: concept
contentKey: spring.core.scope-lifecycle.scope-proxy
topicContentKey: spring.core.scope-lifecycle
slug: scope-proxy
title: "Bean 범위 불일치와 scoped proxy"
summary: "singleton처럼 긴 수명의 객체가 request처럼 짧은 수명의 객체를 직접 주입받을 때 생기는 수명 불일치와 proxy가 현재 scope의 실제 객체 조회를 호출 시점까지 늦추는 원리를 이해한다"
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html#beans-factory-scopes-other-injection"
    title: "Spring Framework Reference: Scoped Beans as Dependencies"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "짧은 scope Bean을 긴 scope Bean에 주입할 때 scoped proxy/ObjectFactory가 필요한 이유 확인"
---
# Bean 범위 불일치와 scoped proxy

singleton `AuditService`가 요청마다 다른 `RequestContext`를 사용한다고 해 보겠습니다.

```java
@Service
class AuditService {
    private final RequestContext requestContext;

    AuditService(RequestContext requestContext) {
        this.requestContext = requestContext;
    }
}
```

`AuditService`는 애플리케이션 시작 때 한 번 만들어질 수 있지만 request-scoped `RequestContext`는 요청마다 다른 객체여야 하고 애플리케이션 시작 시점에는 아직 HTTP 요청 자체가 없을 수도 있습니다. **긴 수명의 객체가 생성될 때 짧은 수명의 실제 객체를 하나 고정해서 넣는 방식**으로는 두 수명의 의미가 맞지 않습니다.

### 문제를 시간 순서로 보면 명확하다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "singleton 생성 시점과 request-scoped 객체 수명의 불일치",
  "description": "singleton AuditService는 애플리케이션 시작 시점에 한 번 생성되지만, request-scoped RequestContext는 각 HTTP 요청이 도착해야 비로소 존재한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "startup",
        "label": "애플리케이션 시작 (singleton 생성)",
        "detail": "AuditService 생성 시점에 아직 활성 HTTP 요청이 없어 주입할 RequestContext 불명확",
        "badge": "수명 충돌",
        "tone": "danger"
      },
      {
        "id": "req_a",
        "label": "요청 A 처리 시점",
        "detail": "요청 A 전용 RequestContext #A 인스턴스 필요",
        "badge": "Request A",
        "tone": "primary"
      },
      {
        "id": "req_b",
        "label": "요청 B 처리 시점",
        "detail": "요청 A와 격리된 RequestContext #B 인스턴스 필요",
        "badge": "Request B",
        "tone": "success"
      }
    ]
  }
}
```

singleton이 한 `RequestContext` 객체를 계속 들고 있다면 요청 A와 B가 같은 요청 상태를 보거나, 요청이 없는 시작 시점에 객체를 만들지 못해 실패할 수 있습니다.

### scoped proxy는 실제 객체 조회를 호출 시점으로 늦춘다

![Request scoped proxy · 호출 시 대상 선택](/learning/spring/request-scoped-proxy.svg)

singleton과 주입된 proxy는 유지되고, 실제 대상은 현재 요청에 따라 달라집니다. 활성 request scope가 없는 곳에서는 대상 조회가 실패할 수 있습니다.

`AuditService`에는 안정적인 proxy 참조를 주입하고 메서드를 호출할 때 proxy가 현재 활성화된 scope의 실제 객체를 찾아 위임합니다. 그래서 singleton 생성 시점과 요청별 실제 객체 생성 시점을 분리할 수 있습니다.

### proxy가 있다고 request scope가 어디서나 생기는 것은 아니다

request scope가 활성화되지 않은 백그라운드 스레드나 애플리케이션 시작 코드에서 실제 객체의 메서드를 호출하면 요청에 묶인 객체를 얻지 못할 수 있습니다. proxy는 **없는 scope를 만들어 주는 장치가 아니라 현재 scope의 실제 객체 조회를 늦추는 장치**입니다.

```java
@Async
void backgroundWork() {
    requestContext.userId(); // 원래 HTTP 요청의 scope가 그대로 있다고 가정하면 위험
}
```

비동기 작업에 필요한 값은 요청에서 명시적으로 복사해 command나 값으로 전달하는 편이 더 분명할 수 있습니다.

### ObjectProvider와 scoped proxy 중 무엇을 쓸까

Spring은 `ObjectProvider<T>`로 호출자가 필요할 때 실제 객체를 가져오게 할 수도 있습니다.

```java
class AuditService {
    private final ObjectProvider<RequestContext> contexts;

    void audit() {
        RequestContext current = contexts.getObject();
    }
}
```

이 방식은 조회가 코드에 드러나지만 애플리케이션 서비스가 Spring의 `ObjectProvider` API를 알게 됩니다. scoped proxy는 기존 타입을 그대로 사용할 수 있지만 호출 시 실제 객체 조회가 일어난다는 사실이 코드에서 덜 보입니다. 어느 방식이 더 읽기 좋은지는 경계와 사용 빈도에 따라 결정합니다.

### prototype도 같은 방식으로 다룰 수 있을까

request scope는 한 HTTP 요청 안에서 같은 대상 객체를 다시 찾는 반면, `prototype`은 **Bean을 조회할 때마다 새 인스턴스를 만드는 범위**입니다. singleton 생성자의 인자로 prototype 객체를 직접 주입하면 생성 시점에 받은 객체 하나가 계속 유지되므로, 이후 메서드를 호출할 때마다 새 인스턴스로 바뀌지 않습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "prototype과 request scope의 주입 방식별 인스턴스 동작 비교",
  "description": "같은 scoped proxy라도 prototype은 메서드 호출마다 새 인스턴스가 생성될 수 있는 반면, request scope는 한 HTTP 요청 동안 같은 인스턴스를 유지한다.",
  "params": {
    "columns": [
      {
        "title": "직접 주입 vs ObjectProvider",
        "badge": "명시적 조회",
        "tone": "primary",
        "summary": "prototype을 작업 단위로 유지하려면 직접 주입 대신 ObjectProvider로 1회 조회한다.",
        "items": [
          { "label": "singleton에 prototype 직접 주입", "value": "생성 시 받은 WorkUnit #1이 영구 고정됨", "tone": "danger" },
          { "label": "ObjectProvider.getObject() 1회 호출", "value": "해당 작업 동안 WorkUnit #2를 일관되게 유지", "tone": "success" }
        ]
      },
      {
        "title": "prototype scoped proxy",
        "badge": "호출마다 새 객체",
        "tone": "warning",
        "summary": "프록시 메서드를 호출할 때마다 컨테이너에서 새 prototype 인스턴스를 조회한다.",
        "items": [
          { "label": "첫 번째 메서드 호출 (begin)", "value": "WorkUnit #3 생성 및 위임", "tone": "warning" },
          { "label": "두 번째 메서드 호출 (finish)", "value": "WorkUnit #4 생성 — 이전 상태가 이어지지 않음", "tone": "danger" }
        ]
      },
      {
        "title": "request scoped proxy",
        "badge": "요청 단위 유지",
        "tone": "success",
        "summary": "같은 HTTP 요청 안에서는 동일한 대상을 유지하고, 다음 요청에서 새 대상으로 바뀐다.",
        "items": [
          { "label": "같은 요청의 두 메서드 호출", "value": "RequestContext #A 동일 인스턴스 유지", "tone": "success" },
          { "label": "다음 HTTP 요청의 호출", "value": "새 요청의 RequestContext #B로 위임", "tone": "primary" }
        ]
      }
    ]
  }
}
```

예를 들어 `WorkUnit.begin()`이 대상 객체 안에 진행 상태를 저장하고 `WorkUnit.finish()`가 그 상태를 읽는다면, **prototype scoped proxy의 각 메서드 호출은 서로 다른 대상**에 위임될 수 있습니다. 이 경우 작업 시작 때 `ObjectProvider<WorkUnit>.getObject()`를 한 번 호출하고 해당 작업 동안 그 객체를 사용하는 편이 의도에 맞습니다. 단순히 “짧은 수명을 가진 Bean은 모두 request scoped proxy와 같은 방식으로 동작한다”고 일반화하면 안 됩니다.

Bean 범위 불일치의 핵심은 proxy annotation을 외우는 것이 아니라 **두 객체의 수명이 다르기 때문에 실제 객체를 언제 결정할 것인가**라는 문제입니다.
