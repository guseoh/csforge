---
kind: concept
contentKey: security.core.access.vertical
topicContentKey: security.core.access
slug: vertical
title: "수직 권한 상승"
summary: "일반 사용자가 관리자 기능을 직접 호출할 때 생기는 수직 권한 상승과, 서버에서 기능별 권한을 검사하는 방법을 이해한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html"
    title: "OWASP Cheat Sheet: Authorization"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "최소 권한과 권한 검증 원칙 확인"
---
# 수직 권한 상승

수평 권한 상승이 “같은 등급 사용자끼리 남의 리소스 접근”이라면 수직 권한 상승은 **낮은 권한 사용자가 더 높은 역할의 기능을 수행**하는 문제입니다.

![수직 권한 상승과 다층 서버 인가 경계](/learning/security/vertical-vs-horizontal-privilege-escalation.svg)

프론트엔드에서 관리자 메뉴를 숨겨도 공격자는 엔드포인트 URL을 직접 호출할 수 있습니다. 화면 표시 여부는 인가 경계가 아닙니다.

### route-level rule로 큰 경계를 막는다

```java
http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/admin/**").hasRole("ADMIN")
    .anyRequest().authenticated()
);
```

이런 포괄적인 규칙은 관리자 경로 전체의 기본 경계를 만들기 좋습니다.

### 중요한 유스케이스는 메서드에서도 보호할 수 있다

```java
@PreAuthorize("hasRole('ADMIN')")
public void publishCanonicalContent(...) { ... }
```

컨트롤러 외의 호출자가 서비스를 사용할 수 있거나 유스케이스 자체가 높은 권한을 요구한다면 메서드 보안을 추가할 수 있습니다. 다만 모든 계층에 애너테이션을 중복해 정책의 위치를 불분명하게 만들지 않습니다.

메서드에 `@PreAuthorize`를 **붙이는 것만으로 보안 검사 동작이 보장되지는 않습니다.** 예를 들어 Spring 설정에 `@EnableMethodSecurity`를 활성화하고, Spring이 관리하는 빈을 **프록시 경유**로 호출해야 기본 메서드 보안 인터셉터가 적용됩니다.

```java
@Configuration
@EnableMethodSecurity
class MethodSecurityConfig {
}
```

단순히 `new AdminService()`로 만든 객체나 같은 빈 내부의 `this.publishCanonicalContent()`처럼 프록시를 우회하는 호출에는 일반적인 proxy 기반 인가가 적용되지 않을 수 있습니다. 실제 일반 사용자로 관리자 메서드를 호출하는 **거부 테스트**까지 확인해야 합니다. 관련 L3 Concept인 `security.core.context-authz.method-security`에서 호출 경계를 더 깊게 다룹니다.

### 역할 hierarchy를 과도하게 단순화하지 않는다

관리자가 모든 데이터에 접근할 수 있어야 하는지, 고객 지원 담당자는 환불 없이 조회만 할 수 있어야 하는지처럼 권한을 기능 단위로 나눌 필요가 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "역할별 기능 단위 권한 분리 예시",
  "description": "단일 관리자 역할에 모든 권한을 몰아주기보다 고객 지원과 관리자처럼 기능 단위 권한을 나누어 최소 권한 원칙을 적용합니다.",
  "params": {
    "columns": [
      {
        "title": "ROLE_SUPPORT",
        "badge": "고객 지원",
        "tone": "primary",
        "summary": "조회 중심 업무에 필요한 최소 권한만 부여",
        "items": [
          {
            "label": "ORDER_READ",
            "value": "주문 내역 조회 허용",
            "tone": "success"
          },
          {
            "label": "MEMBER_READ",
            "value": "회원 정보 조회 허용",
            "tone": "success"
          },
          {
            "label": "CATALOG_WRITE",
            "value": "미부여 (변경 불가)",
            "tone": "neutral"
          }
        ]
      },
      {
        "title": "ROLE_ADMIN",
        "badge": "운영 관리자",
        "tone": "warning",
        "summary": "조회 권한과 더불어 카탈로그 변경 권한 포함",
        "items": [
          {
            "label": "ORDER_READ",
            "value": "주문 내역 조회 허용",
            "tone": "success"
          },
          {
            "label": "MEMBER_READ",
            "value": "회원 정보 조회 허용",
            "tone": "success"
          },
          {
            "label": "CATALOG_WRITE",
            "value": "상품·카탈로그 변경 허용",
            "tone": "warning"
          }
        ]
      }
    ]
  }
}
```

수직 권한 상승 방어의 핵심은 역할 이름이 아닙니다. **서버가 고권한 작업에 명시적 권한을 요구하고, 허용 규칙이 없으면 거부하는가**입니다.
