---
kind: concept
contentKey: infrastructure.core.reliability.backup-restore
topicContentKey: infrastructure.core.reliability
slug: backup-restore
title: "백업·복구와 RPO/RTO"
summary: "백업 파일의 존재와 실제 서비스 복구 가능성을 구분하고 RPO·RTO에 맞는 복구 시점·순서·시험을 설계한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://csrc.nist.gov/pubs/sp/800/34/r1/upd1/final"
    title: "NIST SP 800-34 Rev. 1 (2010 Updated): Contingency Planning Guide"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "2010년 갱신된 정식 NIST 지침에서 재해 복구·비상계획 수립과 복구 절차 검증을 읽는다. 특정 서비스의 현재 운영 기준이나 RPO/RTO 목표를 대신하는 것은 아니다."
    displayOrder: 1
    relationNote: "시스템별 복구 우선순위, 대체 처리·복구 절차 및 정기 시험 근거를 확인한다. 종전 /r1/final은 Withdrawn 및 다운로드 불가이므로 갱신된 /r1/upd1/final을 읽는다."
  - url: "https://www.postgresql.org/docs/current/continuous-archiving.html"
    title: "PostgreSQL Documentation: Continuous Archiving and PITR"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "WAL archive와 base backup을 사용한 PostgreSQL point-in-time recovery 절차를 확인한다."
    displayOrder: 2
    relationNote: "데이터베이스 백업과 시점 복구 참고"
---
# 백업·복구와 RPO/RTO

백업 작업이 성공했다는 로그만으로 장애 때 서비스를 복구할 수 있다고 말할 수는 없습니다. **얼마나 최근 시점까지 데이터를 되살려야 하는지(RPO), 서비스 중단 후 얼마 안에 다시 제공해야 하는지(RTO)**를 먼저 정하고 실제 복구가 그 목표를 만족하는지 확인해야 합니다.

![RPO·RTO · 손실 범위와 중단 시간](/learning/infrastructure-cloud/rpo-rto-timeline.svg)

마지막 복구 가능 시점 이후의 변경을 복구할 수 없다는 예입니다. RPO와 RTO는 목표이고 15분·60분은 실제 사례의 시간 범위입니다.

RTO는 서비스가 중단된 시점부터 복구될 때까지 허용할 **최대 시간 목표**입니다. 위 사례에서 실제 중단 시간은 60분이므로, 55분인 복구 작업 소요 시간만으로 RTO 달성 여부를 판단해서는 안 됩니다.

### 복제본과 백업은 실패를 막는 범위가 다르다

복제본(replica)은 주 시스템 장애 시 빠르게 전환하거나 읽기 부하를 분산하는 데 도움이 될 수 있습니다. 하지만 잘못된 DELETE나 잘못된 애플리케이션 쓰기 역시 복제본에 전달될 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "논리적 삭제 오류의 주 시스템·복제본 전파",
  "description": "복제본은 주 시스템의 변경을 그대로 따라가므로 잘못된 DELETE나 버그성 쓰기도 복제본에 동일하게 반영됩니다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "mistake", "label": "사용자 실수 DELETE", "detail": "잘못된 조건의 삭제·갱신 쿼리가 실행됩니다.", "tone": "danger" },
      { "id": "primary", "label": "주 시스템 반영", "detail": "원본 데이터베이스에 삭제 변경이 정상 커밋됩니다.", "tone": "warning" },
      { "id": "replica", "label": "복제본에도 동일 반영", "detail": "복제 스트림을 통해 복제본에서도 데이터가 함께 삭제되므로 별도 백업이 필요합니다.", "tone": "danger" }
    ]
  }
}
```

이런 실패에서 이전 상태로 돌아가려면 독립된 백업, 버전 관리, 시점 복구 같은 별도 복구 수단이 필요합니다.

### 복구는 DB 하나만 되살리는 작업이 아닐 수 있다

서비스 상태가 DB, 객체 저장소, Secret, 스키마 버전에 걸쳐 있다면 복구 순서도 함께 설계해야 합니다.

```text
1. 필요한 저장소/DB 복구
2. 스키마·애플리케이션 버전 호환성 확인
3. Secret·설정 연결
4. 애플리케이션 시작
5. 핵심 읽기/쓰기 검증
6. 트래픽 복귀
```

DB 백업은 성공했지만 객체 저장소의 사용자 파일이 없거나 현재 애플리케이션이 복구된 스키마를 읽지 못한다면 서비스는 아직 복구된 것이 아닙니다.

### 복구 시험이 백업을 검증한다

백업을 오랫동안 실제로 열어 보지 않으면 손상, 권한 누락, 암호화 키 문제, 문서와 다른 복구 절차를 장애 당일에 처음 발견할 수 있습니다. 격리된 환경에서 정기적으로 복구하고 실제 걸린 시간과 핵심 데이터 검증 결과를 기록해야 합니다.

백업의 핵심 지표는 파일 개수가 아니라 **원하는 시점의 데이터를 실제로 복원하고, 의존성을 맞춰 서비스가 목표 시간 안에 다시 동작하는가**입니다.
