---
kind: concept
contentKey: security.core.filter-chain.security-filter-chain
topicContentKey: security.core.filter-chain
slug: security-filter-chain
title: "보안 필터 체인의 선택과 실행 순서"
summary: "`FilterChainProxy`가 요청에 처음 일치하는 `SecurityFilterChain` 하나를 선택하고 그 안의 필터를 순서대로 실행하는 구조를 이해한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://docs.spring.io/spring-security/reference/servlet/architecture.html#servlet-securityfilterchain"
    title: "Spring Security Reference: SecurityFilterChain"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "FilterChainProxy가 여러 SecurityFilterChain 중 일치하는 체인을 선택하는 동작 확인"
---
# 보안 필터 체인의 선택과 실행 순서

Spring Security에서 `SecurityFilterChain` 빈을 여러 개 정의해도 모든 필터가 매 요청에 실행되지는 않습니다. `FilterChainProxy`는 순서대로 체인을 확인하고 **요청에 처음 일치하는 체인 하나의 필터만 실행**합니다.

![보안 체인의 첫 일치와 미일치](/learning/security/first-matching-security-chain.svg)

예시 두 체인만 등록한 경우입니다. 보다 구체적인 체인을 먼저 두고 필요하면 마지막 catch-all 체인을 배치합니다.

두 경로가 겹치므로 체인 A를 먼저 두면 관리자 요청도 A에서 처리됩니다. 관리자 요청에 별도 인증·인가가 필요하다면 `/api/admin/**` 체인을 먼저 배치하고, 일반 `/api/**` 체인을 그 뒤에 둬야 합니다. 등록 순서만 믿지 말고 실제 요청이 어느 체인에 일치하는지도 확인해야 합니다.

### 어느 체인에도 일치하지 않으면?

`http.securityMatcher("/api/**")`는 **이 SecurityFilterChain이 적용되는 요청 범위**를 결정합니다. 그 안의 `authorizeHttpRequests().requestMatchers(...)`나 `anyRequest()`는 **이미 선택된 체인 내부**의 인가 규칙만 평가합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "securityMatcher와 체인 내부 인가 규칙의 분리",
  "description": "securityMatcher(\"/api/**\")는 체인 A가 적용될 요청 범위만 결정합니다. 일치하지 않는 /admin/users는 다른 체인이 없으면 보안 보호 밖에 놓일 수 있습니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "match",
        "label": "체인 A: securityMatcher(\"/api/**\")",
        "detail": "요청 경로가 체인 A의 적용 범위에 속하는지 먼저 판별한다",
        "tone": "primary",
        "branches": [
          {
            "label": "체인 A 선택 → 인증 검사",
            "condition": "/api/orders",
            "detail": "체인 A 내부의 anyRequest().authenticated() 적용",
            "tone": "success"
          },
          {
            "label": "체인 A 미적용 → 보호 누락 위험",
            "condition": "/admin/users",
            "detail": "일치하는 다른 SecurityFilterChain이 없으면 보안 필터 미적용",
            "tone": "danger"
          }
        ]
      },
      {
        "id": "rule",
        "label": "선택된 체인 내부 인가 규칙 평가",
        "detail": "authorizeHttpRequests 규칙은 매칭된 체인 안에서만 동작한다",
        "tone": "neutral"
      }
    ]
  }
}
```

예를 들어 별도로 `/admin/**` 체인을 만들지 않았고 catch-all 체인도 없다면 `/admin/users`는 A 내부의 `anyRequest().authenticated()`에 의해 보호되지 않습니다. 서비스 정책에 맞는 마지막 catch-all 체인을 명시적으로 배치해 인증 또는 거부 규칙을 적용하고, **체인 밖에서 누락되는 경로가 없는지 실제 요청으로 확인**해야 합니다. 모든 경로를 단순히 `permitAll`로 설정하는 것과, 체인 자체가 일치하지 않는 것은 서로 다릅니다.

### 필터 실행 순서가 보안 동작을 결정한다

인가 필터가 현재 `Authentication`을 사용하려면 앞선 단계에서 인증 결과가 보안 컨텍스트에 준비돼 있어야 합니다. 예외 처리 필터도 자신이 감싸는 필터에서 발생한 예외를 처리하므로 위치가 중요합니다.

Spring Security가 기본 필터 순서를 구성합니다. 사용자 정의 필터를 추가할 때는 어느 필터 앞이나 뒤에서 실행할지 명시해야 합니다.

```java
http.addFilterBefore(customFilter, UsernamePasswordAuthenticationFilter.class);
```

### `permitAll`은 필터 체인 제외가 아니다

`permitAll()`은 인가 단계에서 접근을 허용한다는 뜻입니다. 해당 요청도 선택된 체인의 다른 필터를 통과하므로 CSRF·CORS·보안 컨텍스트 처리가 적용될 수 있습니다.

### 문제를 추적할 때는 선택된 체인부터 본다

같은 엔드포인트에 예상과 다른 인증 방식이 적용되면 다음을 확인합니다.

1. 어느 `SecurityFilterChain`이 요청에 처음 일치했는지
2. 선택된 체인에 어떤 필터가 들어 있는지
3. 사용자 정의 필터가 어디에 배치됐는지
4. 최종 인가 규칙이 무엇인지

체인 선택과 필터 순서를 따라가면 응답을 만든 지점을 좁힐 수 있습니다. `SecurityFilterChain`은 HTTP 요청이 통과하는 **순서 있는 보안 처리 흐름**입니다.
