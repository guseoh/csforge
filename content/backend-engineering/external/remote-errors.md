---
kind: concept
contentKey: backend.core.external.remote-errors
topicContentKey: backend.core.external
slug: remote-errors
title: "원격 응답 검증과 오류 번역"
summary: "HTTP status·body parsing·schema·business status를 단계별로 검증하고 외부 공급자의 오류 표현을 내부에서 필요한 안정적인 결과와 실패 의미로 번역한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.rfc-editor.org/rfc/rfc9110"
    title: "RFC 9110 HTTP Semantics"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "HTTP response status와 representation semantics 확인"
  - url: "https://docs.spring.io/spring-framework/reference/web/webmvc-client.html"
    title: "Spring Framework Reference: REST Clients"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "HTTP response를 application object로 변환하는 client 경계 확인"
---
# 원격 응답 검증과 오류 번역

외부 API가 `200 OK`를 반환했다고 우리 유스케이스까지 성공한 것은 아닙니다. HTTP status는 응답의 한 층위일 뿐이고, body를 정상적으로 읽을 수 있는지, 필요한 필드와 허용된 값이 있는지, 공급자가 표현한 business 상태가 실제 성공인지까지 확인해야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "원격 HTTP 응답의 다단계 검증과 내부 결과 변환",
  "description": "HTTP 200 OK만으로 성공을 단정하지 않고, 헤더·본문 파싱·스키마 검증·비즈니스 상태 해석을 거쳐 내부 결과나 실패로 확정합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "http",
        "label": "HTTP Status / Headers 확인",
        "detail": "응답 코드, Content-Type, Retry-After 등 프로토콜 수준 정보 확인",
        "tone": "neutral"
      },
      {
        "id": "parse",
        "label": "Body Parsing",
        "detail": "응답 본문을 안전하게 역직렬화하고 형식 오류 감지",
        "tone": "neutral"
      },
      {
        "id": "schema",
        "label": "Schema · 필수 값 검증",
        "detail": "필수 식별자·금액·허용 enum 값의 존재와 모순 여부 확인",
        "badge": "Contract Check",
        "tone": "primary"
      },
      {
        "id": "biz",
        "label": "Business Status 해석",
        "detail": "공급자 응답 내 비즈니스 상태가 실제 성공인지 판별",
        "tone": "warning"
      },
      {
        "id": "result",
        "label": "내부 Result 또는 Failure 확정",
        "detail": "애플리케이션이 이해하는 명시적 성공 결과 또는 분류된 실패 반환",
        "tone": "success"
      }
    ]
  }
}
```

### Parsing 성공과 유효한 응답은 다르다

다음 JSON은 문법적으로 정상입니다.

```json
{
  "success": true,
  "orderId": null,
  "status": "APPROVED"
}
```

하지만 성공 응답에서 `orderId`가 반드시 있어야 한다는 공급자 계약이라면 내부에서는 정상 결과로 받아들이면 안 됩니다. JSON deserialize가 성공했다는 사실은 **데이터 구조를 읽을 수 있었다는 뜻이지, 응답 의미가 유효하다는 뜻은 아닙니다.**

외부 adapter에서는 필요한 경우 다음을 단계적으로 확인합니다.

- 기대한 HTTP status와 media type인가?
- body를 허용된 크기와 형식으로 읽을 수 있는가?
- 필수 field와 enum 값이 계약에 맞는가?
- 성공 상태와 식별자 같은 값 조합이 모순되지 않는가?

### 공급자 DTO를 안쪽 모델로 그대로 퍼뜨리지 않는다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Adapter 경계에서의 공급자 DTO 검증 및 내부 모델 번역",
  "description": "외부 공급자 응답 DTO를 애플리케이션 내부로 퍼뜨리지 않고, Adapter 경계에서 검증한 뒤 내부 도메인 결과로 번역합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "vendor",
        "label": "VendorPaymentResponse",
        "detail": "status='CAPTURED', providerRequestId='...' 등 외부 공급자 전용 DTO",
        "badge": "External DTO",
        "tone": "warning"
      },
      {
        "id": "adapter",
        "label": "Adapter 검증 · 번역",
        "detail": "필수 값 누락·상태 모순 여부를 확인하고 내부 모델로 매핑",
        "badge": "Anti-Corruption",
        "tone": "primary"
      },
      {
        "id": "internal",
        "label": "PaymentResult.success(...)",
        "detail": "내부 paymentId와 amount만 담은 안정적인 애플리케이션 결과",
        "badge": "Internal Model",
        "tone": "success"
      }
    ]
  }
}
```

애플리케이션과 도메인이 공급자의 필드 이름, nullable 규칙, error code 체계를 직접 알기 시작하면 공급자 변경이 안쪽 코드 전체의 변경으로 이어집니다. 외부 adapter는 **공급자 표현을 우리 시스템이 정책 판단에 필요한 의미로 변환하는 경계**입니다.

### 실패도 하나의 `RemoteException`으로 뭉개지 않는다

외부 호출 실패 종류에 따라 다음 행동이 달라질 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "원격 호출 실패 유형별 내부 의미 분류",
  "description": "모든 외부 오류를 단일 RemoteException으로 뭉개지 않고, 원인에 따라 재시도·계약 오류·결과 미확정 등으로 구분해야 합니다.",
  "params": {
    "layers": [
      {
        "id": "raw",
        "title": "관측된 원격 실패",
        "tone": "neutral",
        "nodes": [
          { "id": "r429", "label": "Remote 429", "badge": "HTTP 429", "tone": "warning" },
          { "id": "r5xx", "label": "Remote 5xx", "badge": "HTTP 5xx", "tone": "warning" },
          { "id": "malformed", "label": "Malformed Body", "badge": "Parse Error", "tone": "danger" },
          { "id": "timeout", "label": "Response Timeout", "badge": "No Response", "tone": "danger" }
        ]
      },
      {
        "id": "meaning",
        "title": "내부 실패 분류 및 후속 판단",
        "tone": "primary",
        "nodes": [
          { "id": "m_rate", "label": "Rate Limited", "detail": "Retry-After 및 속도 제한 정책 반영", "tone": "warning" },
          { "id": "m_unavail", "label": "Temporarily Unavailable 후보", "detail": "멱등성·deadline 확인 후 제한적 재시도 검토", "tone": "warning" },
          { "id": "m_invalid", "label": "Invalid Response / 계약 오류", "detail": "재시도보다 응답 계약·공급자 변경 점검 필요", "tone": "danger" },
          { "id": "m_unknown", "label": "Outcome Unknown 가능", "detail": "원격에서 이미 커밋되었을 가능성을 유지하고 대사", "tone": "danger" }
        ]
      }
    ],
    "flows": [
      { "from": "r429", "to": "m_rate", "tone": "warning" },
      { "from": "r5xx", "to": "m_unavail", "tone": "warning" },
      { "from": "malformed", "to": "m_invalid", "tone": "danger" },
      { "from": "timeout", "to": "m_unknown", "tone": "danger" }
    ]
  }
}
```

이 차이를 유지하면 application은 제한된 retry를 할지, 사용자에게 실패를 즉시 알릴지, 결과 조회를 시도할지 결정할 수 있습니다. 다만 외부의 모든 status와 exception class를 내부 enum으로 그대로 복제할 필요는 없습니다. **우리 정책이 실제로 구분해야 하는 실패만 안정적인 내부 의미로 남깁니다.**

### 원격 오류 body를 그대로 노출하지 않는다

공급자의 error response에는 HTML, stack trace, 내부 식별자, 예상보다 큰 body, 민감한 값이 들어 있을 수 있습니다. 이를 우리 API 응답이나 로그에 그대로 복사하면 정보 노출과 로그 용량 문제가 생길 수 있습니다.

대신 필요한 원인 분류와 공급자 request id 같은 진단 식별자는 보존하고, 외부 사용자에게는 우리 API의 오류 계약으로 번역합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "원격 오류 발생 시 운영 로그와 API 응답의 정보 분리",
  "description": "공급자 오류 본문을 그대로 노출하지 않고, 운영 진단 정보와 외부 API 오류 계약을 분리해 안전하게 전달합니다.",
  "params": {
    "columns": [
      {
        "title": "운영 로그 (Internal)",
        "badge": "진단용 보존",
        "tone": "primary",
        "summary": "장애 추적에 필요한 식별자와 정제된 원인만 기록합니다.",
        "items": [
          { "label": "포함 정보", "value": "provider request id + 안전한 원인 분류 정보", "tone": "primary" },
          { "label": "주의 사항", "value": "민감 정보나 과도한 raw HTML/body 전체 복사 지양", "tone": "warning" }
        ]
      },
      {
        "title": "API 응답 (External)",
        "badge": "안정적 계약",
        "tone": "success",
        "summary": "클라이언트에게는 내부 구현을 숨긴 제품 오류 계약으로 번역합니다.",
        "items": [
          { "label": "포함 정보", "value": "stable product error code + correlation id", "tone": "success" },
          { "label": "주의 사항", "value": "공급자 stack trace·내부 식별자 직접 노출 금지", "tone": "danger" }
        ]
      }
    ]
  }
}
```

외부 연동의 핵심은 status code를 많이 분류하는 것이 아니라 **신뢰할 수 없는 원격 응답을 경계에서 검증하고, 안쪽 코드가 실제로 대응할 수 있는 안정적인 결과와 실패 의미로 바꾸는 것**입니다.
