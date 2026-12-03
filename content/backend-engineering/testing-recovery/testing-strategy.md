---
kind: concept
contentKey: backend.core.testing-recovery.testing-strategy
topicContentKey: backend.core.testing-recovery
slug: testing-strategy
title: "테스트 전략과 신뢰 경계"
summary: "모든 것을 통합 테스트로 확인하거나 모든 것을 mock으로 격리하지 않고 실패 비용과 실제 경계에 맞춰 테스트 층을 선택한다."
level: 3
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://docs.spring.io/spring-framework/reference/testing/integration.html"
    title: "Spring Framework Reference: Integration Testing"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "Spring TestContext를 이용한 통합 테스트와 실제 애플리케이션 경계를 검증하는 지원 범위를 확인한다."
  - url: "https://docs.junit.org/current/user-guide/"
    title: "JUnit User Guide"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "Java 테스트 실행과 테스트 구조의 기본 계약을 참고한다."
---
# 테스트 전략과 신뢰 경계

좋은 테스트 전략은 테스트 개수를 많이 만드는 것이 아니라 **어떤 종류의 회귀를 어느 비용으로 잡을지**를 결정합니다. 순수 도메인 규칙은 빠른 단위 테스트로 충분할 수 있지만 JPA mapping, transaction, SQL constraint 같은 경계는 실제 프레임워크와 DB를 연결해야 의미가 있습니다.

### 무엇을 믿지 않는지에 따라 테스트가 달라진다

| 위험 | 적합한 검증 예 |
| --- | --- |
| 계산·상태 전이 버그 | 단위 테스트 |
| Controller 검증·HTTP 상태 | MVC/API slice 테스트 |
| JPA mapping·query | DB 통합 테스트 |
| 외부 vendor API의 실패·스키마·timeout | HTTP client + 응답 stub/mock server 기반 계약 테스트 |
| migration·import 멱등성 | 실제 PostgreSQL 통합 테스트 |
| 전체 사용자 흐름 | 소수의 end-to-end 테스트 |

예를 들어 결제 공급자 adapter에 **순수 fake**를 주입하면 결제 성공·실패라는 유스케이스 분기와 도메인 상태를 빠르게 검증할 수 있지만, 실제 HTTP client의 직렬화·헤더·timeout 처리까지 검증한 것은 아닙니다. 반면 로컬 **stub/mock HTTP 서버**에 실제 client를 붙이면 응답 코드와 본문이 어떻게 해석되는지 검증할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "로컬 Stub/Mock HTTP 서버로 검증해야 할 원격 실패 시나리오",
  "description": "순수 fake만으로는 HTTP 클라이언트의 응답 해석·오류 번역을 검증할 수 없으므로, 로컬 stub HTTP 서버로 주요 경계 응답을 직접 테스트합니다.",
  "params": {
    "layers": [
      {
        "id": "stub",
        "title": "Stub / Mock HTTP 응답 시나리오",
        "tone": "warning",
        "nodes": [
          { "id": "s200", "label": "200 OK + 필수값 누락", "detail": "transactionId 누락 응답", "tone": "danger" },
          { "id": "s429", "label": "429 Too Many Requests", "detail": "속도 제한 응답", "tone": "warning" },
          { "id": "s500", "label": "500 Internal Error", "detail": "원격 서버 내부 오류", "tone": "warning" },
          { "id": "sto", "label": "응답 없는 Timeout", "detail": "지연·유실로 시간 초과", "tone": "danger" }
        ]
      },
      {
        "id": "verify",
        "title": "클라이언트 · 어댑터 검증 기대 동작",
        "tone": "primary",
        "nodes": [
          { "id": "v200", "label": "응답 계약 오류 처리", "detail": "정상으로 저장하지 않고 계약 위반으로 거부", "tone": "primary" },
          { "id": "v429", "label": "재시도 정책 확인", "detail": "Retry-After·남은 deadline·멱등성 정책 점검", "tone": "primary" },
          { "id": "v500", "label": "재시도·실패 기록 확인", "detail": "재시도 가능 여부 판별 및 진단 로그 기록", "tone": "primary" },
          { "id": "vto", "label": "결과 미확정 유지·대사", "detail": "원격 성공 가능성을 유지하고 대사 대상으로 전환", "tone": "danger" }
        ]
      }
    ],
    "flows": [
      { "from": "s200", "to": "v200", "tone": "danger" },
      { "from": "s429", "to": "v429", "tone": "warning" },
      { "from": "s500", "to": "v500", "tone": "warning" },
      { "from": "sto", "to": "vto", "tone": "danger" }
    ]
  }
}
```

테스트용 provider fixture에는 실제 계약의 **버전/샘플 생성 근거**를 기록하고 토큰·고객 식별자 같은 민감값을 제거해야 합니다. HTTP stub이 통과해도 실제 공급자가 그 계약을 지킨다는 보장은 없으므로, 필요하면 provider sandbox 검증과 운영 관측으로 계약의 외부 경계를 보완합니다.

mock repository로 테스트가 통과했다고 해서 실제 UNIQUE 제약, isolation, lazy loading이 맞다는 보장은 없습니다. 반대로 모든 작은 계산을 실제 DB와 함께 테스트하면 느리고 실패 원인도 흐려집니다.

### 테스트는 구현 상세가 아니라 계약에 붙인다

메서드 내부 호출 순서까지 모두 mock verify하면 리팩터링만 해도 테스트가 깨집니다. 가능한 경우 입력과 결과 상태, 외부 경계의 호출 계약을 검증합니다.

```text
Given  : 주문이 CREATED
When   : 결제 완료 처리
Then   : PAID로 전이되고 완료 시각이 기록됨
Reject : 이미 CANCELLED면 전이 불가
```

### 운영 환경과 다른 테스트 환경도 위험하다

H2에서만 통과하고 PostgreSQL에서는 실패하는 SQL·locking 동작이 있을 수 있습니다. canonical storage가 PostgreSQL이라면 중요한 영속성 계약은 같은 DB 계열에서 검증하는 편이 신뢰도가 높습니다. 특히 UNIQUE 경쟁, transaction rollback, 실제 migration/import처럼 DB 자체가 보장을 제공하는 동작은 mock이나 다른 DB의 유사 동작만으로 대체하지 않습니다.

테스트 전략의 핵심은 빠른 피드백과 실제 경계 신뢰도를 **한 종류의 테스트로 모두 해결하려 하지 않는 것**입니다.
