---
kind: concept
contentKey: cache.core.operations.hot-key
topicContentKey: cache.core.operations
slug: hot-key
title: "핫 키와 접근 편향"
summary: "특정 키에 요청이 집중되면 캐시 히트 상황에서도 한 노드·네트워크 경로·연결이 병목이 될 수 있음을 이해하고 읽기 분산의 최신성 비용을 판단한다."
level: 3
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/"
    title: "Redis Documentation: Redis cluster specification"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: "키의 해시 슬롯 배치와 동일 키 읽기 분산의 경계 확인"
  - url: "https://redis.io/docs/latest/develop/use-cases/cache-aside/"
    title: "Redis Documentation: Redis cache-aside"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: "반복 조회와 캐시 접근 패턴 확인"
---
# 핫 키와 접근 편향

캐시 적중률이 높아도 캐시 자체가 병목이 될 수 있습니다. 요청 대부분이 하나의 인기 키에 몰리면 그 키가 위치한 노드와 네트워크 경로, 연결에 트래픽이 집중되기 때문입니다.

![핫 키 · 적중률과 노드별 부하 편향](/learning/cache/hot-key-shard-skew.svg)

모든 요청이 히트하는 가상의 분포 예입니다. Redis Cluster의 동일 키는 동일 hash slot에 매핑됩니다. replica 읽기, L1, 복제 키는 별도 전략이며 최신성 비용이 따릅니다.

### 샤드를 늘려도 같은 키는 한 위치에 남을 수 있다

키 기반 샤딩은 보통 키의 해시 값을 이용해 저장 위치를 정합니다. 따라서 서로 다른 키는 여러 노드에 나뉘지만 **같은 키를 향한 요청 자체가 자동으로 여러 샤드로 분산되지는 않습니다.** Redis Cluster에서도 동일한 키는 하나의 해시 슬롯을 기준으로 라우팅됩니다.

이 점 때문에 핫 키 문제는 “클러스터 노드를 늘리면 해결된다”로 단순화할 수 없습니다.

### 복제하면 읽기는 분산되지만 최신성 비용이 생긴다

아주 자주 읽고 조금 오래되어도 괜찮은 값이라면 애플리케이션 로컬 캐시, 읽기 복제본(read replica), 의도적으로 복제한 캐시 키를 검토할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "인기 키 복제를 통한 읽기 부하 분산",
  "description": "자주 읽히는 인기 값을 여러 로컬 캐시와 공유 Redis에 복제하면 단일 지점 집중을 완화할 수 있습니다.",
  "params": {
    "layers": [
      {
        "id": "source",
        "title": "인기 데이터 원본",
        "tone": "primary",
        "nodes": [
          { "id": "hot-val", "label": "인기 값 (Hot Key)", "detail": "읽기 트래픽이 집중되는 핵심 항목", "tone": "primary" }
        ]
      },
      {
        "id": "replicas",
        "title": "복제된 읽기 계층",
        "subtitle": "읽기는 분산되지만 최신성 동기화 비용 발생",
        "tone": "success",
        "nodes": [
          { "id": "local-a", "label": "로컬 캐시 A", "badge": "L1", "tone": "success" },
          { "id": "local-b", "label": "로컬 캐시 B", "badge": "L1", "tone": "success" },
          { "id": "shared-redis", "label": "공유 Redis", "badge": "L2", "tone": "primary" }
        ]
      }
    ],
    "flows": [
      { "from": "hot-val", "to": "local-a", "label": "복제", "tone": "success" },
      { "from": "hot-val", "to": "local-b", "label": "복제", "tone": "success" },
      { "from": "hot-val", "to": "shared-redis", "label": "복제", "tone": "primary" }
    ]
  }
}
```

하지만 복사본이 많아질수록 쓰기와 무효화가 더 복잡해집니다. 여러 인스턴스의 로컬 캐시를 얼마나 빨리 지울 수 있는지, 복제본이 얼마나 오래된 값을 반환할 수 있는지 먼저 확인해야 합니다.

### 캐시 스탬피드와는 다른 문제다

캐시 스탬피드는 키가 만료되어 여러 요청이 동시에 **캐시 미스**를 만나 원본 조회를 반복하는 문제입니다. 핫 키는 캐시가 정상적으로 **히트**하고 있어도 특정 저장 위치에 요청이 몰리는 문제입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "핫 키 vs 캐시 스탬피드 원인 비교",
  "description": "핫 키는 정상 캐시 히트가 한 지점에 몰리는 문제이고, 캐시 스탬피드는 만료 순간 미스로 원본 조회가 중복되는 문제입니다.",
  "params": {
    "columns": [
      {
        "title": "핫 키 (Hot Key)",
        "badge": "히트 집중",
        "tone": "warning",
        "summary": "캐시가 정상적으로 히트하고 있어도 특정 샤드·노드에 요청이 과도하게 집중됩니다.",
        "items": [
          { "label": "발생 상태", "value": "캐시 히트 상태에서 지속 발생", "tone": "warning" },
          { "label": "병목 지점", "value": "특정 캐시 노드·파티션의 CPU·네트워크 포화", "tone": "danger" }
        ]
      },
      {
        "title": "캐시 스탬피드 (Stampede)",
        "badge": "미스 중복",
        "tone": "danger",
        "summary": "키 만료 순간 여러 요청이 동시에 캐시 미스를 만나 원본 조회와 재생성을 반복합니다.",
        "items": [
          { "label": "발생 상태", "value": "키 만료·무효화 직후 동시 캐시 미스", "tone": "danger" },
          { "label": "병목 지점", "value": "원본 DB로의 중복 조회 및 재생성 작업 폭증", "tone": "warning" }
        ]
      }
    ]
  }
}
```

같은 인기 키에서 두 문제가 함께 나타날 수 있지만 관측해야 할 지표와 해결책은 다릅니다.

핫 키를 다룰 때는 전체 QPS만 보지 말고 **키별·노드별 트래픽 편향과 CPU·네트워크 사용량**을 함께 봐야 합니다. 복제를 선택한다면 성능 이득과 함께 오래된 값·무효화 비용까지 제품 요구에 맞는지 판단해야 합니다.
