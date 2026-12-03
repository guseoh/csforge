---
kind: concept
contentKey: cache.core.consistency.stampede
topicContentKey: cache.core.consistency
slug: stampede
title: "동시 만료와 캐시 폭주"
summary: "인기 키가 만료될 때 여러 요청이 동시에 원본을 조회하는 캐시 스탬피드를 이해하고 요청 병합·잠금·선제 갱신의 비용을 비교한다."
level: 3
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://redis.io/docs/latest/develop/use-cases/cache-aside/"
    title: "Redis Documentation: Redis cache-aside"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "인기 키 만료와 캐시 스탬피드 완화 흐름 확인"
---
# 동시 만료와 캐시 폭주

캐시는 원본 저장소의 부하를 줄이기 위해 사용하지만, 인기 키가 만료되는 순간에는 반대로 원본에 요청을 한꺼번에 몰아넣을 수 있습니다. 여러 요청이 거의 동시에 캐시 미스를 만나면 모두 같은 DB 조회나 외부 호출을 시작하기 때문입니다.

![Cache Stampede · 동시 미스와 요청 병합](/learning/cache/stampede-single-flight.svg)

한 키, 하나의 정상 재생성 담당, 대기 요청 모두 제한 시간 안에 결과를 받는 예입니다. 분산 환경에서 소유권 만료나 담당 장애가 있으면 중복 재생성이 발생할 수 있습니다.

이처럼 하나의 값을 다시 채우기 위해 동일한 비싼 작업이 중복 실행되는 현상을 **캐시 스탬피드(cache stampede)**라고 합니다.

### 한 요청만 값을 다시 만들게 할 수 있다

요청 병합(single-flight)이나 짧은 잠금을 사용하면 한 요청만 원본 조회와 캐시 채우기를 수행하고 나머지는 그 결과를 기다리게 할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Single-flight 기반 캐시 스탬피드 완화",
  "description": "동시에 발생한 캐시 미스 중 한 요청만 원본 조회와 캐시 채우기를 수행하고 나머지 요청은 결과를 기다려 재조회합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "miss",
        "label": "동시 캐시 미스 요청 유입",
        "detail": "만료된 인기 키에 다수 요청이 동시에 도달합니다.",
        "tone": "warning",
        "branches": [
          {
            "label": "재생성 담당 요청",
            "condition": "잠금·병합 획득",
            "detail": "원본 DB 조회 후 새 값을 캐시에 저장합니다.",
            "tone": "primary"
          },
          {
            "label": "나머지 동시 요청",
            "condition": "대기",
            "detail": "원본을 중복 조회하지 않고 대기 후 캐시를 재조회합니다.",
            "tone": "neutral"
          }
        ]
      },
      {
        "id": "filled",
        "label": "캐시 재충전 및 일괄 응답",
        "detail": "단일 원본 조회 결과를 여러 요청이 공유해 DB 부하 폭증을 막습니다.",
        "tone": "success"
      }
    ]
  }
}
```

하지만 잠금을 추가하면 새로운 상태가 생깁니다. 값을 다시 만드는 요청이 중간에 종료됐을 때 잠금은 언제 풀리는지, 기다리는 요청은 얼마나 오래 대기할지, 잠금 TTL이 너무 짧아 두 요청이 동시에 재생성을 시작하지는 않는지 정해야 합니다.

### 만료되기 전에 갱신할 수도 있다

오래된 값을 잠시 반환해도 되는 조회라면 캐시 항목이 완전히 사라지기 전에 한 요청이 백그라운드 갱신을 시작하고 나머지는 기존 값을 계속 사용할 수 있습니다.

![만료 전 선제 갱신과 Stale-While-Revalidate 타임라인](/learning/cache/stampede-stale-while-revalidate.svg)

논리적 만료(Soft TTL)와 물리적 만료(Hard TTL) 사이에 요청이 도달하면 다수는 기존 값을 즉시 받고 갱신 잠금을 잡은 한 요청만 백그라운드에서 원본을 다시 읽어 채웁니다.

이 방식은 만료 순간의 폭주를 줄이지만 최신성 계약이 허용해야 합니다. 결제 상태처럼 오래된 값을 돌려주면 안 되는 데이터에 기계적으로 적용할 수는 없습니다.

### 대기 요청 자체도 자원이다

원본 조회 수를 1개로 줄였어도 수천 요청이 하나의 결과를 기다리며 작업 자원이나 연결을 붙잡으면 또 다른 병목이 생길 수 있습니다. 따라서 대기 시간 제한과 동시에 기다릴 수 있는 요청 수도 제한해야 합니다.

캐시 스탬피드 대응의 목표는 잠금을 넣는 것이 아니라 **동일한 재생성 작업의 중복을 제한하면서도 대기와 오래된 값의 비용을 통제하는 것**입니다. 어떤 전략이 필요한지는 키의 접근 편향, 재생성 비용, 허용 가능한 최신성부터 측정해 판단합니다.
