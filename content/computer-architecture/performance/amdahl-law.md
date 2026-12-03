---
kind: concept
contentKey: computer-architecture.core.performance.amdahl-law
topicContentKey: computer-architecture.core.performance
slug: amdahl-law
title: "암달의 법칙(Amdahl's Law)"
summary: "개선 가능한 실행 비율과 부분 속도 향상이 전체 성능 개선의 상한을 만드는 이유를 계산한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/parallel-perf.html"
    title: "Cornell CS 3410 Spring 2026: Performance in Parallel Programming"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "순차 구간·병렬 구간·동기화 비용과 암달의 법칙을 확인한다."
    displayOrder: 1
    relationNote: "Modeling Parallel Performance의 직렬 비율과 speedup 한계를 확인한다."
---
# 암달의 법칙(Amdahl's Law)

성능 개선은 빨라진 부분이 전체 실행 시간에서 얼마나 큰 비율을 차지하는지에 제한된다. 전체 실행 중 비율 `p`인 부분을 `s`배 빠르게 만들었다면 개선 후 정규화한 실행 시간은 다음처럼 생각할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "암달의 법칙(Amdahl's Law)의 실행 시간과 속도 향상 공식",
  "description": "개선 가능한 비율 p를 s배 빠르게 해도 개선되지 않는 (1 - p) 구간은 그대로 남아 전체 속도 향상을 제한한다.",
  "params": {
    "columns": [
      {
        "title": "개선 후 실행 시간 (New Time)",
        "badge": "(1 - p) + p / s",
        "tone": "primary",
        "items": [
          { "label": "미개선 구간", "value": "1 - p (그대로 유지)", "tone": "warning" },
          { "label": "개선 구간", "value": "p / s (s배 단축)", "tone": "success" }
        ]
      },
      {
        "title": "전체 속도 향상 (Speedup)",
        "badge": "1 / ((1 - p) + p / s)",
        "tone": "success",
        "items": [
          { "label": "계산식", "value": "기준 시간 1을 개선 후 실행 시간으로 나눈 비율" },
          { "label": "핵심 제약", "value": "p가 작으면 s를 아무리 키워도 speedup 증가 폭이 작음", "tone": "warning" }
        ]
      }
    ]
  }
}
```

개선 전후의 실행 시간은 다음처럼 나뉜다.

![개선하지 않은 구간의 길이를 유지해 전체 효과의 한계를 표현합니다.](/learning/computer-architecture/amdahl-bars.svg)

*개선하지 않은 구간의 길이를 유지해 전체 효과의 한계를 표현합니다.*

개선하지 않은 `(1-p)` 부분은 그대로 남는다는 점이 핵심이다.

### 작은 부분을 크게 개선해도 전체 효과는 제한될 수 있다

전체 시간의 20%를 차지하는 부분을 10배 빠르게 만들었다고 하자.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "부분 20%를 10배 개선했을 때의 암달의 법칙 계산 예시",
  "description": "전체의 20%(p=0.2)를 10배(s=10) 빠르게 만들어도 나머지 80%(0.8)가 그대로 남아 전체 실행 시간은 0.82, 속도 향상은 약 1.22배에 그친다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "in", "label": "p = 0.2, s = 10", "badge": "20% 구간 10배 개선", "detail": "개선되지 않는 구간은 0.8(80%)이다.", "tone": "primary" },
      { "id": "nt", "label": "new time = 0.8 + 0.02", "badge": "0.82", "detail": "개선된 20%가 2%로 줄지만 미개선 80%가 지배한다.", "tone": "warning" },
      { "id": "sp", "label": "speedup ≈ 1.22×", "badge": "1 / 0.82", "detail": "10배 국소 개선이 전체에서는 약 1.22배 향상에 머문다.", "tone": "danger" }
    ]
  }
}
```

개선 대상 자체는 10배 빨라졌지만 전체 실행은 약 1.22배만 빨라진다.

### 무한히 빨라져도 개선하지 않은 부분은 남는다

개선 대상의 속도를 무한히 높인다고 가정하면 `p/s`는 0에 가까워진다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "무한 속도 향상(s → ∞) 시의 이론적 최대 Speedup 상한",
  "description": "개선 구간 p의 시간이 0에 수렴해도 미개선 구간 (1 - p)가 남으므로 최대 속도 향상은 1 / (1 - p)를 넘을 수 없다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "inf", "label": "개선 구간 속도 s → ∞", "badge": "p / s → 0", "detail": "개선 대상 시간이 이상적으로 0에 가까워진다.", "tone": "primary" },
      { "id": "rem", "label": "미개선 구간 (1 - p) 잔존", "badge": "예: p=0.3 → 0.7 잔존", "detail": "직렬 또는 미개선 구간은 줄어들지 않는다.", "tone": "warning" },
      { "id": "max", "label": "최대 Speedup = 1 / (1 - p)", "badge": "예: 최대 1.43×", "detail": "전체 병목 비율 p가 성능 개선의 절대 상한을 결정한다.", "tone": "danger" }
    ]
  }
}
```

전체의 30%만 개선할 수 있다면 나머지 70%는 그대로이므로 이론적 최대 속도 향상은 약 `1.43×`다.

### p는 코드 크기가 아니라 실제 실행 시간의 비율이다

어떤 함수가 소스 코드의 절반을 차지한다고 실행 시간의 절반을 사용하는 것은 아니다. 암달의 법칙에 넣는 `p`는 실제 기준 실행에서 개선 대상이 차지하는 시간 비율이어야 한다.

병렬화에서도 같은 원리를 적용할 수 있다. 병렬로 빨라지는 부분이 커도 반드시 직렬로 남는 구간이 있으면 전체 속도 향상은 그 부분에 제한된다. 실제 멀티코어에서는 동기화와 메모리 경합 같은 추가 오버헤드도 있으므로 결과는 이론적 상한보다 낮을 수 있다.

암달의 법칙이 주는 가장 중요한 판단 기준은 **가장 눈에 띄는 작은 부분이 아니라 전체 실행 시간에서 큰 비율을 차지하는 병목을 먼저 찾으라**는 것이다.
