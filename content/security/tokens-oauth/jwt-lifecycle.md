---
kind: concept
contentKey: security.core.tokens-oauth.jwt-lifecycle
topicContentKey: security.core.tokens-oauth
slug: jwt-lifecycle
title: "JWT 만료·발급자·대상 검증과 폐기 수명주기"
summary: "서명만으로 JWT를 검증해도 발급자·대상·만료 조건을 확인해야 하며, 액세스 토큰의 폐기와 리프레시 토큰 관리에는 서버 상태가 필요할 수 있음을 이해한다."
level: 3
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.rfc-editor.org/rfc/rfc7519"
    title: "RFC 7519: JSON Web Token (JWT)"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "exp·nbf·iss·aud 등 등록된 클레임 확인"
  - url: "https://www.rfc-editor.org/rfc/rfc9700"
    title: "RFC 9700: Best Current Practice for OAuth 2.0 Security"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "액세스·리프레시 토큰 보안과 OAuth 보안 권고 확인"
---
# JWT 만료·발급자·대상 검증과 폐기 수명주기

JWT는 매 요청마다 중앙 저장소를 조회하지 않고 서명을 확인하는 방식으로 사용할 수 있습니다. 다만 서명만 맞는다고 토큰을 받아들여서는 안 됩니다. **신뢰하는 발급자가 이 API를 대상으로 발급했고 아직 유효한 토큰인지** 확인해야 하며, 로그아웃·권한 변경·토큰 탈취에 즉시 대응하려면 별도 서버 상태가 필요할 수 있습니다.

### 서명과 등록된 클레임을 함께 검증한다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "JWT 서명 검증 이후 등록 클레임 검사 단계",
  "description": "서명이 유효하더라도 발급자(iss), 대상(aud), 만료 시각(exp), 사용 시작 시각(nbf) 클레임을 모두 검증해야 안전한 인가가 가능합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "sig",
        "label": "서명이 유효한 토큰 수신",
        "detail": "암호학적 서명 검증을 통과한 JWT",
        "tone": "primary"
      },
      {
        "id": "iss",
        "label": "iss (발급자) 검증",
        "detail": "신뢰하는 발급자(Issuer)가 발행한 토큰인가?",
        "tone": "neutral"
      },
      {
        "id": "aud",
        "label": "aud (대상) 검증",
        "detail": "현재 API가 토큰의 허용 대상(Audience)에 포함되는가?",
        "tone": "neutral"
      },
      {
        "id": "exp",
        "label": "exp (만료 시각) 검증",
        "detail": "현재 시각 기준으로 아직 만료되지 않았는가?",
        "tone": "warning"
      },
      {
        "id": "nbf",
        "label": "nbf (유효 시작 시각) 검증",
        "detail": "토큰 사용 가능 시각이 지났는가?",
        "tone": "success"
      }
    ]
  }
}
```

다른 API용 토큰은 서명이 유효하고 만료 전이어도 이 API에서 사용하면 안 됩니다. 발급자와 대상은 미리 정한 정책과 비교하고, `exp`·`nbf`는 현재 시각과 비교합니다. 이 검증을 통과한 뒤에도 계정 정지나 권한 변경을 즉시 반영해야 한다면 중앙 상태를 조회할지 결정해야 합니다.

### 액세스 토큰에는 발급 시점의 권한 정보가 담긴다

![JWT 만료와 권한 변경 사이의 시간](/learning/security/jwt-revocation-window.svg)

다른 검증 조건이 유효하고 시계 오차 허용을 생략한 예입니다.

리소스 서버가 매 요청마다 계정 상태를 조회하지 않으면 10:15까지 토큰에 담긴 이전 권한을 계속 사용할 수 있습니다. 액세스 토큰의 수명을 줄이면 이 지연 구간이 짧아지지만 즉시 권한 회수를 보장하지는 않습니다.

### 클라이언트에서 토큰을 지워도 서버의 유효성은 바뀌지 않는다

클라이언트가 로컬 토큰을 삭제해도 공격자가 복사본을 갖고 있다면 만료 전까지 사용할 수 있습니다. 즉시 폐기가 필요하면 폐기 목록, 토큰 버전, 토큰 유효성 조회와 같은 서버 상태를 도입해야 합니다. 이때는 중앙 조회에 따른 지연과 가용성 비용을 함께 고려해야 합니다.

### 리프레시 토큰은 더 오래 유효한 자격 증명이다

짧은 액세스 토큰을 갱신하기 위해 리프레시 토큰을 사용한다면 토큰 탈취, 교체, 재사용 감지가 새로운 책임이 됩니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "리프레시 토큰 회전(Rotation)과 재사용 감지",
  "description": "리프레시 토큰 R1을 사용하면 즉시 무효화하고 새 토큰 R2를 발급합니다. 이후 이미 사용된 R1이 다시 제출되면 토큰 탈취로 간주해 해당 계열 전체를 차단합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "use",
        "label": "리프레시 토큰 R1 제출",
        "detail": "액세스 토큰 갱신 요청 수신",
        "tone": "primary"
      },
      {
        "id": "rotate",
        "label": "R1 상태 확인 및 회전",
        "detail": "최초 정상 사용이면 기존 R1을 무효화하고 R2를 발급한다",
        "branches": [
          {
            "label": "정상 사용 → R1 무효화 · R2 발급",
            "condition": "미사용 R1",
            "tone": "success"
          },
          {
            "label": "재사용 감지 → 계열 토큰 폐기",
            "condition": "이미 사용된 R1",
            "detail": "같은 계열의 토큰 탈취 의심으로 세션 차단",
            "tone": "danger"
          }
        ]
      }
    ]
  }
}
```

### 서명 키 교체도 수명주기의 일부다

서명 키를 바꿀 때 이전에 발급된 토큰을 검증하기 위해 기존 검증 키를 일정 기간 유지할 수 있습니다. `kid`와 JWKS는 키 선택을 돕지만, 토큰이 지정한 키를 무조건 신뢰해서는 안 됩니다. 신뢰하는 발급자의 키 집합 안에서 선택해야 합니다.

JWT를 선택할 때는 **중앙 상태 조회를 줄이는 대신 토큰의 유효 기간에 생기는 권한 변경·폐기 지연을 어떻게 다룰지** 결정해야 합니다.
