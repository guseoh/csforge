---
kind: concept
contentKey: java.core.design-patterns.observer-pattern
topicContentKey: java.core.design-patterns
slug: observer-pattern
title: "옵저버(Observer)와 상태 변화 알림"
summary: "발행자와 여러 반응을 분리하면서 동기 호출 순서·구독 시점의 구독자 집합·실패 전파·전달 데이터의 소유권·구독 수명까지 추적해 Observer의 실제 절충점을 이해한다"
level: 2
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/Flow.html"
    title: "Java SE 25 API: Flow"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: publish-subscribe 형태의 JDK 표준 API 참고
---
# 옵저버(Observer)와 상태 변화 알림

하나의 상태 변화에 이메일 발송, 통계 기록, 알림 생성처럼 여러 독립적인 반응이 붙을 수 있습니다. 발행자가 모든 후속 작업을 직접 알면 반응 하나가 추가될 때마다 발행자도 함께 바뀝니다.

Observer 패턴은 **변화가 발생했다는 사실을 알리는 발행자와, 그 변화에 반응하는 여러 구독자를 분리**합니다.

```java
interface OrderCompletedListener {
    void onCompleted(OrderCompleted event);
}
```

```csforge-viz
{
  "version": 1,
  "type": "java-api-contract",
  "title": "동기 리스너 호출과 실패·등록 해제",
  "description": "A 완료 뒤 B가 예외를 던지면 C는 미호출입니다. 앞선 효과는 남고 등록 해제는 별도로 수행합니다.",
  "example": "observer"
}
```

발행자는 구체적인 후속 작업보다 “이 이벤트를 구독자에게 알린다”는 책임을 가집니다.

### Observer는 비동기를 의미하지 않는다

다음 구현은 같은 스레드에서 순서대로 실행되는 동기 호출입니다.

```java
void publish(OrderCompleted event) {
    for (OrderCompletedListener listener : listeners) {
        listener.onCompleted(event);
    }
}
```

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "동기식 Observer 발행(publish) 실행 순서",
  "description": "기본 동기식 옵저버 패턴에서는 publish() 호출 스레드 안에서 등록된 리스너 A, B, C가 차례로 모두 실행된 뒤에야 메서드가 반환됩니다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "pub",
        "label": "publish() 호출",
        "tone": "primary"
      },
      {
        "id": "la",
        "label": "리스너 A 실행",
        "tone": "neutral"
      },
      {
        "id": "lb",
        "label": "리스너 B 실행",
        "tone": "neutral"
      },
      {
        "id": "lc",
        "label": "리스너 C 실행",
        "tone": "neutral"
      },
      {
        "id": "ret",
        "label": "호출자에게 return",
        "tone": "success"
      }
    ]
  }
}
```

A가 오래 걸리면 B와 발행자도 기다립니다. 위 코드에서 A가 예외를 던지면 뒤 구독자는 실행되지 않고 publish도 예외로 끝납니다. 앞서 A가 남긴 외부 효과까지 되돌아가는 것은 아닙니다. 비동기 executor나 메시지 브로커는 Observer와 별개의 실행 모델 결정입니다.

구독자가 알림 도중 등록·해제할 수 있는지도 정해야 합니다. 일반 ArrayList를 그대로 순회하면서 같은 목록을 변경하면 순회가 실패할 수 있습니다. 발행 시작 시점의 구독 목록을 복사해 순회하는 정책이라면 그 발행에서는 복사된 대상에 알리고, 이후 변경은 다음 발행부터 반영할 수 있습니다. 이 방식도 다른 스레드의 동시 등록까지 자동으로 보호하지는 않습니다.

### 실패와 순서가 비즈니스 의미를 가진다면 독립 반응인지 다시 본다

구독자 하나의 실패를 전체 실패로 볼지, 기록하고 다음 구독자를 계속 실행할지는 계약에 따라 다릅니다. 이메일 실패처럼 핵심 상태 변화를 되돌릴 필요가 없는 반응도 있고, 반드시 선행 작업이 성공해야 하는 업무 단계도 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "Observer 분리 vs 명시적 Orchestration 선택 기준",
  "description": "핵심 상태와 독립적인 후속 반응은 Observer로 분리하기 좋고, 엄격한 순서와 실패 전파가 중요한 업무 단계는 명시적 오케스트레이션이 더 명확합니다.",
  "params": {
    "columns": [
      {
        "title": "Observer 분리",
        "badge": "독립 후속 반응",
        "tone": "primary",
        "items": [
          {
            "label": "적합한 흐름",
            "value": "이메일 발송·감사 로그 등 독립적인 부가 반응"
          },
          {
            "label": "장점",
            "value": "발행자와 구독자 간 결합도 완화"
          }
        ]
      },
      {
        "title": "명시적 Orchestration",
        "badge": "순서·실패 의존",
        "tone": "warning",
        "items": [
          {
            "label": "적합한 흐름",
            "value": "A 성공 후 B, B 성공 후 C가 반드시 필요한 업무"
          },
          {
            "label": "장점",
            "value": "실행 순서와 실패 보상 흐름이 코드에 드러남"
          }
        ]
      }
    ]
  }
}
```

Observer는 직접 결합을 줄이는 대신 실행 흐름이 덜 눈에 보일 수 있다는 비용이 있습니다.

### 이벤트에는 필요한 사실만 담을 수 있다

가변 aggregate 자체를 그대로 전달하면 구독자가 실행 중인 상태에 결합되거나 변경 시점을 해석하기 어려워질 수 있습니다.

```java
record OrderCompleted(
        long orderId,
        long paidAmount,
        Instant completedAt
) {}
```

이처럼 이벤트를 “완료 시점에 어떤 일이 일어났는가”의 값으로 만들면 구독자는 발행자의 내부 객체를 직접 조작할 필요가 없습니다. 모든 이벤트가 반드시 record여야 하는 것은 아니지만 **구독자가 발행자의 가변 내부 상태를 불필요하게 공유하지 않는지**는 확인할 가치가 있습니다.

### 구독 수명도 책임의 일부다

발행자가 listener를 강한 참조로 보관하면 등록된 listener는 구독이 유지되는 동안 도달 가능한 객체로 남습니다.

```java
class Publisher {
    private final List<Listener> listeners = new ArrayList<>();
}
```

짧게 살아야 할 객체가 오래 사는 발행자에 등록된다면 `subscribe()`뿐 아니라 언제 `unsubscribe()`해야 하는지도 설계해야 합니다.

Observer는 객체 간 알림 구조를 말합니다. Kafka 같은 메시지 브로커의 durable 저장 공간, 재시도, delivery 의미론까지 자동으로 포함하지 않습니다. **발행자와 반응을 분리한다는 구조와 실제 전달 실행 모델을 구분**하는 것이 핵심입니다.
