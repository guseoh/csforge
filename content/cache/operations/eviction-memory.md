---
kind: concept
contentKey: cache.core.operations.eviction-memory
topicContentKey: cache.core.operations
slug: eviction-memory
title: "퇴출 정책과 메모리 예산"
summary: "캐시 메모리 한계를 넘을 때 어떤 키를 제거할지 결정하는 퇴출 정책을 작업 집합·캐시 적중률·재생성 비용과 연결한다."
level: 2
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://redis.io/docs/latest/develop/reference/eviction/"
    title: "Redis Documentation: Key Eviction"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "maxmemory와 LRU/LFU/noeviction 계열 퇴출 정책 확인"
---
# 퇴출 정책과 메모리 예산

캐시는 메모리를 무한히 사용할 수 없습니다. Redis가 `maxmemory` 한계에 도달하면 설정된 **퇴출 정책(eviction policy)**에 따라 일부 키를 제거하거나 새 쓰기를 거부할 수 있습니다. 중요한 점은 **어떤 키가 사라져도 원본에서 다시 만들 수 있어야 한다**는 것입니다.

![Redis 퇴출 · 정책별 후보 집합](/learning/cache/eviction-policy-candidates.svg)

일반 Redis OSS 퇴출 정책의 기본 후보 집합을 단순화했습니다. 보호된 키 등 제품·버전별 추가 조건은 생략합니다. volatile 계열에서 후보가 없으면 메모리를 늘리는 명령이 실패할 수 있습니다.

### 정책은 접근 패턴에 대한 가정이다

최근 사용한 값을 오래 남기고 싶다면 LRU 계열, 자주 사용되는 값을 남기고 싶다면 LFU 계열을 검토할 수 있습니다. `allkeys-*` 계열은 만료 설정 여부와 무관하게 키를 퇴출 후보로 삼고, `volatile-*` 계열은 TTL이 설정된 키만 후보로 삼습니다. 일반적인 volatile 정책에서 후보가 없다면 메모리를 늘리는 명령은 noeviction처럼 거부될 수 있습니다. `maxmemory`는 프로세스 RSS 전체의 절대 상한과 동일하지 않으므로 실제 메모리도 관측합니다.

다만 Redis의 LRU/LFU는 교과서적인 완전 정렬을 그대로 구현하는 것이 아닙니다. LRU는 표본 추출(sampling)을 사용하는 근사 정책이고 LFU도 확률적 카운터와 감쇠를 사용합니다. 따라서 특정 키가 정확히 다음 퇴출 대상이라고 단정하기보다 **전체 부하에서의 캐시 적중률과 퇴출 발생률**을 봐야 합니다.

### 키 개수보다 실제 메모리와 재생성 비용을 본다

큰 값 몇 개가 작은 인기 값을 밀어내면 키 개수는 많지 않아도 캐시 적중률이 크게 떨어질 수 있습니다. 반대로 자주 쓰이지 않는 작은 값이 많아도 실제 **작업 집합(working set)**과 퇴출 특성은 달라집니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "캐시 메모리 압박이 원본 DB 부하로 번지는 연쇄 경로",
  "description": "작업 집합보다 캐시 메모리가 작으면 퇴출과 미스가 연쇄적으로 증가해 결국 원본 DB 지연까지 상승한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "pressure", "label": "메모리 압박", "badge": "maxmemory 도달", "detail": "큰 값 유입이나 트래픽 증가로 캐시 한계에 도달한다.", "tone": "warning" },
      { "id": "evict", "label": "퇴출 증가", "badge": "Eviction 급증", "detail": "아직 재사용될 인기 키까지 밀려나기 시작한다.", "tone": "danger" },
      { "id": "miss", "label": "캐시 미스 증가", "badge": "적중률 하락", "detail": "요청이 캐시에서 충족되지 못하고 원본 경로로 빠진다.", "tone": "warning" },
      { "id": "db", "label": "원본 DB 부하 상승", "badge": "지연 전파", "detail": "DB 조회와 재생성 비용이 급증하며 전체 응답 시간이 늘어난다.", "tone": "danger" }
    ]
  }
}
```

```csforge-viz
{
  "version": 2,
  "family": "structure",
  "preset": "cache-eviction",
  "title": "캐시 퇴출 정책 비교 (LRU · LFU · FIFO)",
  "description": "반복 인기 키(A)와 일회성 스캔 키(C, D, E)가 섞일 때 LRU·LFU·FIFO의 적중률과 퇴출 대상 차이를 확인한다.",
  "params": {
    "capacity": 3,
    "policies": ["LRU", "LFU", "FIFO"],
    "defaultPolicy": "LFU",
    "sequence": ["A", "A", "B", "A", "C", "D", "A", "B", "E", "A"]
  }
}
```

그래서 메모리 사용량, 직렬화된 값의 크기, 퇴출 발생률, 캐시 적중률, 미스 이후 원본 조회 비용을 함께 관측합니다.

### 캐시 쓰기 실패와 원본 쓰기 실패는 다르다

PostgreSQL 커밋이 성공한 뒤 Redis가 `noeviction`이나 장애로 `SET`에 실패했다고 해서 원본 데이터까지 실패한 것은 아닙니다. Cache-Aside 구조라면 다음 조회에서 다시 채우거나 일정 기간 캐시 없이 동작할 수 있습니다.

퇴출 정책을 고르는 핵심은 LRU와 LFU 이름을 외우는 것이 아니라 **제한된 메모리 안에서 어떤 작업 집합을 유지할 때 실제 원본 부하와 사용자 지연 시간이 가장 안정적인지**를 측정하는 것입니다.
