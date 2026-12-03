---
kind: concept
contentKey: spring.core.config.configuration-binding
topicContentKey: spring.core.config
slug: configuration-binding
title: "타입 안전 설정 바인딩"
summary: "관련 property를 @ConfigurationProperties 객체로 묶고 Duration·URI·범위 같은 타입과 검증을 시작 계약으로 만들며, 해당 타입을 Spring Bean으로 등록해야 실제 설정 값이 연결된다는 점을 이해한다"
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://docs.spring.io/spring-boot/reference/features/external-config.html#features.external-config.typesafe-configuration-properties"
    title: "Spring Boot Reference: Type-safe Configuration Properties"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "@ConfigurationProperties 바인딩과 타입 안전 외부 설정 확인"
---
# 타입 안전 설정 바인딩

property를 필요할 때마다 문자열 key로 읽으면 설정 구조가 코드 곳곳에 퍼집니다.

```java
@Value("${payment.timeout}")
private long timeout;

@Value("${payment.base-url}")
private String baseUrl;
```

`timeout` 단위가 무엇인지, URL 형식이 유효한지, 두 값이 같은 설정 그룹인지 필드만 보고 알기 어렵습니다. `@ConfigurationProperties`는 관련 값을 하나의 설정 객체로 묶어 **애플리케이션이 기대하는 실행 환경 계약**을 타입으로 표현할 수 있습니다.

```java
@ConfigurationProperties(prefix = "payment")
public record PaymentProperties(
        URI baseUrl,
        Duration connectTimeout,
        int maxRetries
) { }
```

```yaml
payment:
  base-url: https://sandbox.example
  connect-timeout: 2s
  max-retries: 3
```

### `@ConfigurationProperties` 타입도 Spring Bean으로 등록되어야 한다

`@ConfigurationProperties`를 타입에 붙이는 것은 어떤 prefix를 어떤 객체에 바인딩할지 정의하는 단계입니다. 그 타입이 실제로 Spring 컨테이너의 관리 대상이 되어야 애플리케이션 시작 과정에서 설정 값이 바인딩됩니다.

Spring Boot에서는 대표적으로 `@ConfigurationPropertiesScan`으로 설정 타입을 스캔할 수 있습니다.

```java
@SpringBootApplication
@ConfigurationPropertiesScan
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
```

특정 타입만 명시적으로 등록하고 싶다면 `@EnableConfigurationProperties`를 사용할 수도 있습니다.

```java
@Configuration
@EnableConfigurationProperties(PaymentProperties.class)
class PaymentConfig {
}
```

즉, `@ConfigurationProperties` 선언만 보고 “이 객체가 자동으로 Bean이 된다”고 일반화하면 안 됩니다. **설정 바인딩 정보와 Bean 등록 경로를 함께 확인해야 실제 실행 흐름이 완성됩니다.**

### 문자열을 의미 있는 타입으로 변환한다

`URI`, `Duration`, enum 같은 타입을 사용하면 잘못된 값이 바인딩 시점에 드러날 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "외부 설정 문자열의 타입 안전 변환",
  "description": "@ConfigurationProperties는 외부 설정의 원시 문자열을 Duration, URI, enum 같은 의미 있는 Java 타입으로 바인딩 시점에 변환한다.",
  "params": {
    "columns": [
      {
        "title": "원시 설정 문자열",
        "badge": "YAML / Env",
        "tone": "neutral",
        "summary": "단위나 형식이 문자열로만 표현되어 오타나 잘못된 단위를 컴파일·바인딩 시점에 놓치기 쉽다.",
        "items": [
          { "label": "connect-timeout", "value": "\"2s\" (문자열)", "tone": "neutral" },
          { "label": "base-url", "value": "\"https://sandbox.example\" (문자열)", "tone": "neutral" },
          { "label": "mode", "value": "\"STRICT\" (문자열)", "tone": "neutral" }
        ]
      },
      {
        "title": "바인딩된 강타입 객체",
        "badge": "Type-Safe",
        "tone": "primary",
        "summary": "의미 있는 Java 타입으로 변환되어 잘못된 형식은 시작 시점에 즉시 드러난다.",
        "items": [
          { "label": "Duration", "value": "Duration.ofSeconds(2) — 단위 명확화", "tone": "success" },
          { "label": "URI", "value": "URI.create(...) — 형식 검증 포함", "tone": "success" },
          { "label": "Enum", "value": "Mode.STRICT — 허용 값 집합 제한", "tone": "success" }
        ]
      }
    ]
  }
}
```

이것은 단순 편의가 아니라 이후 코드가 매번 문자열 해석과 단위 확인을 반복하지 않게 만듭니다.

### 시작 검증으로 잘못된 실행 환경을 거부할 수 있다

```java
@Validated
@ConfigurationProperties(prefix = "worker")
public record WorkerProperties(
        @Min(1) @Max(100) int concurrency,
        @NotNull Duration timeout
) { }
```

운영 환경에서 `concurrency=0`이 들어왔다면 요청 처리 중에 이상하게 실패하기보다 애플리케이션 시작에서 설정 오류로 멈추는 편이 보통 더 안전합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "시작 시점 설정 검증과 Fail-Fast 흐름",
  "description": "잘못된 환경 값이 들어오면 @Validated 바인딩 단계에서 애플리케이션 기동을 중단해 배포 단계에서 오류를 조기 발견한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "invalid_env",
        "label": "잘못된 환경 값 유입",
        "detail": "예: 운영 환경에서 concurrency=0 또는 null timeout 설정",
        "badge": "Input",
        "tone": "warning"
      },
      {
        "id": "bind_validate",
        "label": "바인딩 및 Bean Validation 실패",
        "detail": "@ConfigurationProperties 바인딩과 @Validated 제약(@Min, @NotNull) 위반 감지",
        "badge": "Fail-Fast",
        "tone": "danger"
      },
      {
        "id": "startup_abort",
        "label": "애플리케이션 시작 실패",
        "detail": "잘못된 상태로 요청을 처리하지 않고 배포·기동 단계에서 즉시 문제를 드러냄",
        "badge": "조기 발견",
        "tone": "primary"
      }
    ]
  }
}
```

### 설정 검증이 업무 규칙을 대신하지 않는다

`max-retries` 범위 같은 설정 불변식은 설정 객체에 적합하지만 주문 가능한 상태나 할인 정책은 요청·도메인 상태에 따라 달라집니다. `@ConfigurationProperties` 검증이 강력하다고 모든 도메인 검증을 이곳으로 옮기는 것은 책임 혼합입니다.

### 비밀값을 타입 안전하게 묶어도 노출 위험은 남는다

```java
record PaymentProperties(String apiKey, URI baseUrl) { }
```

이 record를 로그에 그대로 출력하면 `toString()`을 통해 비밀값이 노출될 수 있습니다. 비밀값을 가진 설정 객체는 디버그 로그와 Actuator 노출까지 고려해야 합니다. 타입 안전성은 기밀성을 보장하지 않습니다.

### 설정 객체를 어디까지 넘길까

애플리케이션 전체에 `PaymentProperties`를 주입해 모든 클래스가 설정 구조를 알게 하기보다, 설정 경계에서 필요한 값을 사용해 `PaymentClient`를 만들고 서비스에는 완성된 클라이언트를 주입하면 설정 세부가 퍼지는 것을 줄일 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "설정 경계에서 협력 객체로 이어지는 의존 흐름",
  "description": "설정 객체(PaymentProperties)를 서비스 전반에 퍼뜨리지 않고 설정 경계에서 클라이언트 생성에만 사용해 결합도를 낮춘다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "env",
        "label": "Environment",
        "detail": "외부 프로퍼티·환경 변수 원천",
        "badge": "Source",
        "tone": "neutral"
      },
      {
        "id": "props",
        "label": "PaymentProperties",
        "detail": "prefix 기반 타입 안전 바인딩 및 검증",
        "badge": "Config",
        "tone": "primary"
      },
      {
        "id": "client",
        "label": "PaymentClient",
        "detail": "설정 경계에서 필요한 값만 받아 완성된 협력 객체 생성",
        "badge": "Adapter",
        "tone": "success"
      },
      {
        "id": "service",
        "label": "애플리케이션 서비스",
        "detail": "설정 구조 대신 완성된 클라이언트에 의존",
        "badge": "Domain",
        "tone": "neutral"
      }
    ]
  }
}
```

설정 바인딩은 파일을 record로 바꾸는 기능을 넘어 **실행 환경의 입력을 명시적인 타입과 시작 불변식으로 변환하는 경계**입니다.
