---
kind: concept
contentKey: cache.core.consistency.ttl-freshness
topicContentKey: cache.core.consistency
slug: ttl-freshness
title: "만료 시간(TTL)과 최신성 허용 범위"
summary: "TTL을 단순 만료 시간으로 보지 않고 업무가 허용하는 오래된 값의 시간, 변경 빈도, 재생성 비용과 연결해 정한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://redis.io/docs/latest/develop/use-cases/cache-aside/"
    title: "Redis Documentation: Redis cache-aside"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "키별 TTL과 오래된 값을 제한하는 최신성 경계 확인"
---
# 만료 시간(TTL)과 최신성 허용 범위

TTL(Time To Live)은 캐시 항목이 **얼마 동안 존재할 수 있는지** 제한하는 기술 수단입니다. 하지만 “TTL이 60초이므로 데이터는 항상 60초 이내로 최신이다”라고 단순화하면 안 됩니다. 원본이 언제 바뀌었는지와 캐시가 언제 만들어졌는지에 따라 실제 오래된 정도는 달라집니다.

![TTL · 항목 수명과 오래된 값의 구간](/learning/cache/ttl-stale-window.svg)

한 번 채운 값이 갱신·재삽입 없이 만료되는 경우입니다. Redis에서 논리적 만료와 물리적 메모리 회수 시점은 다를 수 있습니다. 오래된 조회가 늦게 재삽입되면 TTL만으로 원본 기준 최신성 상한을 보장하지 못합니다.

따라서 TTL을 정하기 전에 **이 데이터가 얼마 동안 오래되어도 괜찮은가**를 제품 의미로 정해야 합니다.

### 데이터마다 허용 가능한 최신성이 다르다

변경이 드문 카테고리 설명은 몇 분 정도 이전 값이어도 문제가 작을 수 있습니다. 반면 사용자가 방금 제출한 학습 결과나 권한 상태처럼 즉시 반영되어야 하는 값은 같은 TTL을 적용하기 어렵습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "데이터 특성별 허용 최신성과 TTL 선택",
  "description": "변경 빈도와 즉시 반영 요구 수준에 따라 긴 TTL과 짧은 TTL·즉시 무효화·캐시 우회를 구분해 적용합니다.",
  "params": {
    "columns": [
      {
        "title": "변경이 드문 조회 데이터",
        "badge": "긴 TTL 검토",
        "tone": "primary",
        "summary": "카테고리 설명처럼 몇 분 정도 이전 값이어도 업무 영향이 작은 데이터입니다.",
        "items": [
          { "label": "허용 오래됨", "value": "상대적으로 넓음 (수 분 이상 허용 가능)", "tone": "success" },
          { "label": "적용 전략", "value": "긴 TTL로 캐시 히트율을 높여 원본 부하 절감", "tone": "primary" }
        ]
      },
      {
        "title": "방금 바뀐 개인 상태",
        "badge": "즉시 반영 필요",
        "tone": "warning",
        "summary": "방금 제출한 학습 결과나 권한 상태처럼 최신성이 즉시 보장되어야 하는 값입니다.",
        "items": [
          { "label": "허용 오래됨", "value": "매우 좁거나 없음", "tone": "danger" },
          { "label": "적용 전략", "value": "짧은 TTL · 즉시 무효화 · 중요 읽기 캐시 우회 검토", "tone": "warning" }
        ]
      }
    ]
  }
}
```

TTL은 캐시 서버 설정 하나가 아니라 키 종류별 최신성 계약이 될 수 있습니다.

### 무효화 실패의 안전망으로 사용할 수 있다

원본 변경 뒤 캐시 키를 즉시 삭제하더라도 네트워크 오류나 프로세스 장애로 삭제가 실패할 수 있습니다. 고정 TTL이 있고 오래된 값의 재삽입이나 TTL 갱신이 없다면 해당 항목이 무기한 남는 것은 막을 수 있습니다. 오래된 원본 조회가 뒤늦게 값을 다시 채우면 새 TTL이 시작될 수 있으므로 TTL만으로 원본 변경 시점부터의 최신성 상한을 보장하지 않습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "무효화 성공·실패 분기와 TTL 안전망",
  "description": "DB 커밋 후 캐시 삭제가 실패해도 고정 TTL이 있으면 오래된 값이 무기한 잔류하는 상황을 줄일 수 있습니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "db-commit",
        "label": "원본 DB 커밋 완료",
        "detail": "원본 저장소에 최신 값이 확정된 뒤 관련 캐시 키 삭제를 시도합니다.",
        "tone": "primary",
        "branches": [
          {
            "label": "DEL 성공",
            "condition": "정상 무효화",
            "detail": "다음 조회에서 캐시 미스가 발생해 최신 값을 재생성합니다.",
            "tone": "success"
          },
          {
            "label": "DEL 실패",
            "condition": "네트워크·장애",
            "detail": "TTL 종료 전까지 이전 값이 반환될 수 있지만 무기한 잔류는 방지됩니다.",
            "tone": "warning"
          }
        ]
      },
      {
        "id": "ttl-expire",
        "label": "TTL 만료로 최종 정리",
        "detail": "무효화가 누락된 항목도 TTL 만료 시 자연스럽게 제거됩니다.",
        "tone": "neutral"
      }
    ]
  }
}
```

따라서 TTL은 무효화를 대신하는 것이 아니라 **실패했을 때 오래된 상태가 지속되는 시간을 제한하는 보조 장치**로 볼 수 있습니다.

### 너무 짧은 TTL도 비용이 있다

TTL을 무조건 짧게 잡으면 캐시 미스가 많아지고 원본 저장소 조회가 늘어납니다. 인기 키가 비슷한 시각에 함께 만료되면 순간적으로 DB 요청이 폭증할 수도 있습니다. 이런 부하 패턴에서는 만료 시각에 작은 지터(jitter)를 섞거나 만료 전에 미리 갱신하는 전략을 검토할 수 있습니다.

좋은 TTL은 캐시 적중률 하나를 최대화하는 숫자가 아니라 **오래된 값을 허용할 시간과 원본 조회 비용 사이의 균형점**입니다.
