---
kind: concept
contentKey: backend.core.time-money.instant-zone
topicContentKey: backend.core.time-money
slug: instant-zone
title: "절대 시점과 시간대 계약"
summary: "발생한 사건의 절대 시점과 사용자가 해석하는 지역 시간을 분리하고 저장소·API·예약 정책 사이에서 timezone 의미가 유실되지 않게 설계한다."
level: 3
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/Instant.html"
    title: "Java SE 25 API: Instant"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "timeline의 한 시점을 나타내는 Instant 계약 확인"
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/time/ZoneId.html"
    title: "Java SE 25 API: ZoneId"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "지역 기반 시간대 규칙을 나타내는 ZoneId 계약 확인"
---
# 절대 시점과 시간대 계약

백엔드에서 시간 오류는 `Instant`와 `LocalDateTime`의 API 차이를 몰라서만 생기지 않습니다. **저장하려는 값이 이미 발생한 사건의 시점인지, 특정 지역 달력에 묶인 업무 시간인지 구분하지 않은 채 API와 DB를 오갈 때** 의미가 사라지는 경우가 많습니다.

주문 생성이나 결제 승인처럼 이미 발생한 사건은 세계 어디서 보더라도 같은 순간이어야 합니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "단일 절대 시점(UTC Instant)과 지역별 시간대 표시",
  "description": "결제 승인처럼 이미 발생한 사건은 하나의 절대 시점(2026-09-15T00:30:00Z)으로 저장하고, 화면 표시 시점에 각 지역 시간대 규칙으로 변환합니다.",
  "params": {
    "layers": [
      {
        "id": "instant",
        "title": "절대 사건 시점 (Canonical Instant)",
        "tone": "primary",
        "nodes": [
          {
            "id": "utc",
            "label": "결제 승인 시점 (UTC)",
            "detail": "2026-09-15T00:30:00Z — 세계 어디서나 동일한 순간",
            "badge": "Instant",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "zones",
        "title": "지역 시간대별 표시 (Presentation)",
        "tone": "success",
        "nodes": [
          {
            "id": "seoul",
            "label": "Asia/Seoul 표시",
            "detail": "2026-09-15 09:30 (UTC+09:00)",
            "badge": "KST",
            "tone": "success"
          },
          {
            "id": "ny",
            "label": "America/New_York 표시",
            "detail": "해당 시점의 서머타임 등 지역 규칙에 따른 시각",
            "badge": "EDT / EST",
            "tone": "neutral"
          }
        ]
      }
    ],
    "flows": [
      { "from": "utc", "to": "seoul", "label": "Asia/Seoul 변환", "tone": "success" },
      { "from": "utc", "to": "ny", "label": "America/New_York 변환", "tone": "neutral" }
    ]
  }
}
```

이런 값은 서버 기본 timezone과 분리된 절대 시점으로 저장하고 API에서도 offset/UTC 의미가 드러나게 표현하는 편이 안전합니다.

반대로 "매주 월요일 오전 9시 서울 시간에 실행"은 아직 하나의 `Instant`가 아닙니다. 다음 실행 시점을 계산하려면 `09:00`이라는 local time뿐 아니라 `Asia/Seoul` 같은 지역 규칙이 필요합니다. `+09:00` 같은 offset 하나만 저장하면 DST를 사용하는 지역이나 장기 예약에서 원래 업무 의미를 보존하지 못할 수 있습니다.

### 저장소와 API가 같은 의미를 보게 한다

문제는 Java type 하나를 고르는 데서 끝나지 않습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "API·애플리케이션·DB·화면 전반의 시간 의미 일관성 파이프라인",
  "description": "시간 오류를 막으려면 Java 타입 선택뿐 아니라 외부 입력 파싱부터 DB 저장, 응답 변환까지 전체 구간이 같은 시간 의미를 유지해야 합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "req",
        "label": "외부 요청 입력",
        "detail": "\"2026-09-15T09:30:00+09:00\" 등 오프셋이 포함된 문자열",
        "tone": "neutral"
      },
      {
        "id": "parse",
        "label": "API Parsing",
        "detail": "오프셋/시간대 정보를 잃지 않고 파싱",
        "tone": "primary"
      },
      {
        "id": "app",
        "label": "Application 시간 의미 유지",
        "detail": "사건 시점(Instant)과 지역 달력 시각(LocalDateTime+Zone)을 구분",
        "badge": "Domain Meaning",
        "tone": "primary"
      },
      {
        "id": "db",
        "label": "DB 저장 형식 일관화",
        "detail": "TIMESTAMPTZ 등 의미에 맞는 컬럼 타입으로 저장",
        "tone": "success"
      },
      {
        "id": "view",
        "label": "응답 / 화면의 지역 시간 변환",
        "detail": "사용자 시간대(ZoneId)에 맞춰 최종 표시 시각 렌더링",
        "tone": "success"
      }
    ]
  }
}
```

각 단계가 같은 순간을 표현하는지 확인해야 합니다. DB나 serializer가 timezone 정보를 버리거나 서버 기본 timezone으로 다시 해석하면 개발 PC와 production에서 서로 다른 시간이 만들어질 수 있습니다.

### 발생 시각과 업무 달력을 구분한다

다음 두 질문은 서로 다릅니다.

- "이 주문은 정확히 언제 생성됐는가?" → 절대 시점이 핵심입니다.
- "서울 기준 9월 30일 영업 종료까지 주문 가능한가?" → 지역 날짜·시간과 `ZoneId`가 정책의 일부입니다.

두 번째 규칙을 먼저 임의의 UTC 시각으로 바꾼 뒤 원래 지역 규칙을 버리면 DST나 정책 변경을 다시 계산하기 어려워질 수 있습니다.

### DST 전환일에는 같은 지역 시각이 0개 또는 2개의 시점을 가리킨다

2026년 `America/New_York`에서는 **3월 8일 02:30**이 시계를 02:00에서 03:00으로 앞당기는 구간에 걸려 존재하지 않는 지역 시각(gap)입니다. 반대로 **11월 1일 01:30**은 시계를 02:00에서 01:00으로 되돌리면서 두 번 나타나는 지역 시각(overlap)입니다.

![DST · 지역 시각이 가리키는 절대 시점](/learning/backend-engineering/dst-local-time-offsets.svg)

2026년 뉴욕의 표준 DST 규칙을 가정합니다. `ZoneRules.getValidOffsets()`의 0개/2개 결과를 업무 정책으로 처리해야 하며 Java의 기본 `atZone()` 자동 해석과 구별합니다.

Java에서는 `zone.getRules().getValidOffsets(localDateTime)`로 유효한 offset을 확인할 수 있습니다. 예약 계약에서 gap은 **입력 거절** 또는 명시적으로 다음 유효 시각으로 이동하는 정책을 고르고, overlap은 **더 이른 offset / 더 늦은 offset** 중 어느 쪽을 선택할지 결정해야 합니다. 같은 지역 시각을 다시 받았을 때 같은 시점으로 해석해야 한다면 결정한 offset이나 확정된 `Instant`도 보존해야 합니다.

```java
ZoneId zone = ZoneId.of("America/New_York");
LocalDateTime local = LocalDateTime.of(2026, 11, 1, 1, 30);
List<ZoneOffset> candidates = zone.getRules().getValidOffsets(local);

if (candidates.size() != 1) {
    // 예약 정책으로 gap/overlap을 명시적으로 처리한 뒤 Instant 확정
    throw new IllegalArgumentException("지역 시각이 유일하지 않습니다.");
}
Instant reservedAt = local.toInstant(candidates.get(0));
```

이 코드는 유일하지 않은 시각을 거절하는 **예시 업무 정책**이며, Java `atZone()`의 기본 겹침/공백 해석 규칙을 뜻하지 않습니다. 향후 반복 예약은 확정된 단발성 `Instant`만 아니라 원래 지역 규칙을 함께 보존해야 다음 실행일을 올바르게 계산할 수 있습니다.

백엔드에서 시간 모델링의 핵심은 Java 시간 API를 많이 쓰는 것이 아니라 **저장·전송·정책 계산 사이에서 시간의 의미를 보존하는 것**입니다.
