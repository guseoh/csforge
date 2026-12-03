---
kind: concept
contentKey: database.core.optimizer.statistics
topicContentKey: database.core.optimizer
slug: statistics
title: "통계와 잘못된 행 수 추정"
summary: "ANALYZE가 수집한 분포 통계가 선택도와 JOIN 결과 행 수 추정에 사용되고 데이터 분포 변화나 컬럼 상관관계가 실행 계획 선택을 흔드는 이유를 이해한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.postgresql.org/docs/current/planner-stats.html"
    title: "PostgreSQL Documentation: Statistics Used by the Planner"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: pg_statistic, 고유 값·빈도 높은 값·히스토그램과 확장 통계 확인
---
# 통계와 잘못된 행 수 추정

옵티마이저는 모든 행을 매번 읽어 보고 실행 계획을 선택할 수 없습니다. PostgreSQL은 `ANALYZE`가 수집한 통계를 사용해 조건이 몇 행을 남길지 추정합니다. 데이터가 크게 바뀌었는데 통계가 현실을 반영하지 못하면 **SQL은 그대로인데 실행 계획이 나빠질 수 있습니다.**

### 단일 컬럼 분포를 요약해 둔다

예를 들어 `status`가 다음처럼 분포한다고 해 봅시다.

```text
PAID       90%
CANCELLED   9%
PENDING     1%
```

`WHERE status='PENDING'`과 `WHERE status='PAID'`는 같은 동등 비교 문법이지만 예상 행 수가 크게 다릅니다. 플래너는 most common values, histogram, distinct estimate 등을 활용해 선택도를 추정합니다.

### 두 컬럼의 상관관계는 단순 곱셈으로 틀릴 수 있다

```sql
WHERE country = 'KR'
  AND currency = 'KRW'
```

두 컬럼이 강하게 연관되어 있다면 각각의 독립 선택도를 단순히 곱하면 실제보다 지나치게 작은 값을 예상할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "컬럼 상관관계에서 독립 가정 추정과 실제 분포 비교",
  "description": "country='KR'과 currency='KRW'가 강하게 연관되어 있으면, 두 조건을 독립으로 가정해 단순 곱셈한 추정치(1%)와 실제 비율(9.5%) 사이에 큰 오차가 생긴다.",
  "params": {
    "columns": [
      {
        "title": "독립 가정 추정 (단순 곱셈)",
        "badge": "과소 추정 위험",
        "tone": "warning",
        "summary": "두 컬럼을 서로 무관하다고 보고 각 선택도를 그대로 곱한다.",
        "items": [
          { "label": "country = 'KR'", "value": "단독 선택도 10% 가정", "tone": "neutral" },
          { "label": "currency = 'KRW'", "value": "단독 선택도 10% 가정", "tone": "neutral" },
          { "label": "추정 결과", "value": "10% × 10% = 1% (실제보다 크게 작음)", "tone": "danger" }
        ]
      },
      {
        "title": "실제 데이터 상관 분포",
        "badge": "확장 통계 대상",
        "tone": "success",
        "summary": "KR 사용자는 대부분 KRW를 사용하므로 결합 선택도가 훨씬 크다.",
        "items": [
          { "label": "컬럼 관계", "value": "country='KR'이면 거의 모두 currency='KRW'", "tone": "primary" },
          { "label": "실제 결과", "value": "약 9.5% (추정치의 약 9.5배)", "tone": "success" },
          { "label": "대응 수단", "value": "PostgreSQL 확장 통계(extended statistics)로 보정", "tone": "primary" }
        ]
      }
    ]
  }
}
```

PostgreSQL 확장 통계(extended statistics)는 이런 의존성이나 컬럼 조합을 플래너가 더 잘 추정하도록 도울 수 있습니다.

### 통계가 최신이어도 parameter별 계획이 달라질 수 있다

위 `status` 분포가 최신 통계에 정확히 반영되어도 `PAID`(90%)와 `PENDING`(1%)을 조회하는 데 유리한 접근 경로는 같지 않을 수 있습니다. 예를 들어 소수 행에 접근한다면 인덱스가 유리할 수 있지만, 대부분의 행을 읽을 때는 순차 스캔이 나을 수도 있습니다. **두 값을 같은 SQL의 parameter로 실행할 때**는 통계의 신선도와 별개로 계획 캐시의 선택이 문제를 만들 수 있습니다.

PostgreSQL의 준비된 문장(prepared statement)은 실행할 값이 알려진 **custom plan**과 값을 특정하지 않는 **generic plan**을 사용할 수 있습니다. generic plan은 매번 계획을 만드는 비용을 줄일 수 있지만 값에 따른 큰 선택도 차이를 충분히 반영하지 못할 수 있습니다. 자동 선택은 실행 횟수와 예상 비용 등에 따라 달라지며, `ANALYZE`가 끝났다고 모든 parameter에 최적의 계획이 강제되는 것은 아닙니다.

```sql
PREPARE find_orders(text) AS
SELECT id, member_id FROM orders WHERE status = $1;

EXPLAIN EXECUTE find_orders('PENDING');
EXPLAIN EXECUTE find_orders('PAID');
-- 실제 행 수도 비교하려면, 읽기 전용 SELECT인 이 예에서:
EXPLAIN (ANALYZE, BUFFERS) EXECUTE find_orders('PENDING');
```

두 `EXPLAIN EXECUTE`의 접근 경로와 추정 행 수를 비교하고, 실행 결과의 `actual rows`와 차이가 큰지 확인합니다. generic plan의 표시에는 `$1`과 같은 parameter 기호가 남고 custom plan에는 실행 값이 반영될 수 있습니다. 이 예에서 실제로 어떤 계획이 선택되는지는 **데이터·인덱스·PostgreSQL 버전·실행 이력**에 따라 달라지므로 인덱스 스캔이 반드시 나온다고 단정하면 안 됩니다. `plan_cache_mode`의 강제 설정은 차이를 재현하는 진단 도구일 수 있지만 무조건 `force_custom_plan`으로 고정하는 해법은 아닙니다. [PostgreSQL PREPARE 문서](https://www.postgresql.org/docs/current/sql-prepare.html)에서 선택 조건을 확인할 수 있습니다.

### 통계 수집량을 무조건 크게 올리지 않는다

더 자세한 통계는 추정 정확도를 높일 수 있지만 ANALYZE 시간과 카탈로그 크기, 계획 수립 비용에 영향을 줄 수 있습니다. 특정하게 치우친 컬럼에서 추정 오류가 반복될 때 근거를 갖고 조정합니다.

### 오래된 통계를 의심할 때의 흐름

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "오래된 통계 및 추정 오차 진단 흐름",
  "description": "느린 쿼리에서 EXPLAIN ANALYZE의 예상 행 수와 실제 행 수를 비교해 차이가 크다면 통계 신선도, 데이터 편향, 상관관계, 표현식·파라미터 영향을 순서대로 점검한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "slow",
        "label": "느린 query 관측",
        "detail": "예상보다 지연이 큰 SQL을 진단 대상으로 선정",
        "tone": "warning"
      },
      {
        "id": "explain",
        "label": "EXPLAIN ANALYZE 실행",
        "detail": "노드별 estimated rows와 actual rows를 비교",
        "badge": "오차 확인",
        "tone": "primary",
        "branches": [
          {
            "label": "다른 병목 조사",
            "condition": "estimated ≈ actual",
            "detail": "인덱스 구조, I/O, 정렬, 잠금 등 다른 원인 점검",
            "tone": "neutral"
          },
          {
            "label": "통계·추정 오차 점검",
            "condition": "큰 차이 발생",
            "detail": "플래너의 선택도 추정이 실제 분포와 어긋남",
            "tone": "danger"
          }
        ]
      },
      {
        "id": "causes",
        "label": "추정 오차 원인 후보 분해",
        "detail": "통계 갱신 여부와 데이터 분포 특성을 세분화해 확인",
        "tone": "danger",
        "branches": [
          {
            "label": "통계 신선도 · 데이터 편향",
            "condition": "freshness / skew",
            "detail": "ANALYZE 지연 또는 희소·치우친 값 분포 확인",
            "tone": "warning"
          },
          {
            "label": "컬럼 상관관계",
            "condition": "correlation",
            "detail": "결합 조건 과소 추정 여부 및 확장 통계 검토",
            "tone": "warning"
          },
          {
            "label": "표현식 · 파라미터 계획",
            "condition": "expression / param",
            "detail": "함수식 조건이나 generic plan 선택 영향 확인",
            "tone": "primary"
          }
        ]
      }
    ]
  }
}
```

`ANALYZE`를 한 번 실행하고 끝내기보다 autovacuum/analyze 설정과 테이블 변화 패턴을 함께 봅니다. 통계는 옵티마이저의 입력 데이터이므로 **실제 데이터 분포와 플래너가 알고 있는 세계가 얼마나 가까운지**가 실행 계획 품질을 좌우합니다.
