---
kind: concept
contentKey: database.core.mvcc.cleanup
topicContentKey: database.core.mvcc
slug: cleanup
title: "VACUUM과 오래된 행 버전 정리"
summary: "MVCC가 남긴 dead tuple을 VACUUM이 즉시 파일 축소가 아니라 재사용 가능한 공간으로 정리하고, 오래 실행되는 트랜잭션과 autovacuum 지연이 테이블 팽창·트랜잭션 ID 관리에 미치는 영향을 이해한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/routine-vacuuming.html"
    title: "PostgreSQL Documentation: Routine Vacuuming"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: dead row 회수, 통계, visibility map, 트랜잭션 ID wraparound 관련 VACUUM 역할 확인
---
# VACUUM과 오래된 행 버전 정리

MVCC는 읽기와 쓰기의 충돌을 줄이는 대신 UPDATE와 DELETE 뒤에 **더 이상 최신 상태가 아닌 튜플 버전**을 남길 수 있습니다. 이 오래된 버전과 dead tuple을 영원히 보관하면 테이블과 인덱스가 계속 비대해집니다. PostgreSQL의 VACUUM은 더 이상 필요하지 않은 버전이 차지하던 공간을 재사용할 수 있게 하고 MVCC 운영에 필요한 메타데이터를 관리합니다.

### UPDATE가 많은 테이블에서는 dead tuple이 쌓인다

![VACUUM: 오래된 스냅샷과 버전 회수](/learning/database/mvcc-cleanup.svg)

*PostgreSQL 16의 행 버전 정리 과정입니다. 활성 스냅샷이 아직 필요한 버전은 일반 VACUUM이 회수할 수 없습니다.*

어떤 활성 스냅샷도 A와 B를 볼 필요가 없다고 판단할 수 있어야 안전하게 정리할 수 있습니다.

### VACUUM은 보통 OS 파일 크기를 즉시 줄이는 작업이 아니다

일반 VACUUM은 dead tuple 공간을 테이블 내부에서 **향후 INSERT/UPDATE가 재사용할 수 있게** 합니다. `VACUUM FULL`은 테이블을 재작성해 물리 파일을 줄일 수 있지만 훨씬 강한 잠금과 추가 공간·시간 비용이 있으므로 일반적인 VACUUM과 다릅니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "일반 VACUUM 전후의 페이지 내부 공간 변화",
  "description": "일반 VACUUM은 OS 파일 크기를 즉시 줄이지 않고, dead tuple이 차지하던 슬롯을 향후 INSERT·UPDATE가 재사용할 수 있는 free 공간으로 전환한다.",
  "params": {
    "rows": [
      {
        "label": "VACUUM 전",
        "annotation": "dead tuple 누적",
        "cells": [
          { "value": "dead", "sublabel": "회수 대상", "tone": "danger" },
          { "value": "live", "sublabel": "유효 행", "tone": "success" },
          { "value": "dead", "sublabel": "회수 대상", "tone": "danger" },
          { "value": "live", "sublabel": "유효 행", "tone": "success" }
        ]
      },
      {
        "label": "일반 VACUUM 후",
        "annotation": "파일 유지, 내부 공간 재사용",
        "cells": [
          { "value": "free", "sublabel": "재사용 가능", "tone": "primary" },
          { "value": "live", "sublabel": "유효 행", "tone": "success" },
          { "value": "free", "sublabel": "재사용 가능", "tone": "primary" },
          { "value": "live", "sublabel": "유효 행", "tone": "success" }
        ]
      }
    ]
  }
}
```

### 오래 실행되는 트랜잭션이 정리를 막을 수 있다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "sequence",
  "title": "오래 열린 트랜잭션이 VACUUM 회수를 지연시키는 흐름",
  "description": "T1이 오래된 스냅샷을 유지한 채 열려 있으면, 이후 발생한 UPDATE의 이전 버전을 T1이 볼 가능성이 남아 있어 VACUUM이 해당 버전을 제거할 수 없다.",
  "params": {
    "participants": [
      { "id": "t1", "label": "T1 (장기 트랜잭션)", "role": "오래된 스냅샷 보유", "tone": "danger" },
      { "id": "writers", "label": "T2 / T3 / T4", "role": "반복 UPDATE", "tone": "primary" },
      { "id": "heap", "label": "테이블 힙 페이지", "role": "행 버전 저장", "tone": "neutral" },
      { "id": "vac", "label": "VACUUM", "role": "공간 회수", "tone": "warning" }
    ],
    "steps": [
      { "from": "t1", "to": "heap", "label": "오래된 스냅샷 획득 후 유지", "detail": "idle in transaction 등으로 장시간 종료되지 않음", "kind": "request", "tone": "danger" },
      { "from": "writers", "to": "heap", "label": "UPDATE 반복 수행", "detail": "새 튜플 버전과 이전(old) 버전이 계속 누적됨", "kind": "request", "tone": "primary" },
      { "from": "vac", "to": "heap", "label": "dead tuple 정리 시도", "detail": "활성 스냅샷 가시성 기준(horizon) 확인", "kind": "request", "tone": "warning" },
      { "from": "heap", "to": "vac", "label": "T1이 볼 수 있는 버전 제거 불가", "detail": "T1 종료 전까지 공간 회수 지연 → 테이블 팽창 유발", "kind": "response", "tone": "danger" }
    ]
  }
}
```

`idle in transaction` 상태의 연결 하나가 테이블 팽창을 키울 수 있는 이유가 여기 있습니다. 모든 오래 열린 트랜잭션이 항상 같은 정도로 정리를 막는다고 단정할 수는 없지만, 오래된 스냅샷과 트랜잭션 가시성 범위를 유지하면 dead tuple 회수가 지연될 수 있습니다.

### autovacuum은 선택 기능이 아니라 MVCC 운영의 핵심이다

PostgreSQL은 autovacuum으로 VACUUM/ANALYZE를 자동 수행합니다. 테이블마다 변경량과 작업 부하가 다르기 때문에 매우 큰 갱신 집중 테이블에서는 기본 임계값이 충분한지 관측해야 할 수 있습니다. dead tuple, last_autovacuum, 테이블 크기, 트랜잭션 나이 같은 지표를 함께 봅니다.

VACUUM은 “DB 청소 명령” 한 줄이 아니라 **MVCC가 동시성을 위해 지불한 버전 비용을 회수하는 생명주기 단계**입니다.
