---
kind: concept
contentKey: computer-architecture.core.data-representation.floating-point
topicContentKey: computer-architecture.core.data-representation
slug: floating-point
title: "부동소수점 표현과 반올림(Floating-Point)"
summary: "IEEE 754 이진 부동소수점이 sign·exponent·significand로 넓은 범위의 값을 근사하고 연산마다 반올림 오차가 생길 수 있는 이유를 이해한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://standards.ieee.org/ieee/754/6210/"
    title: "IEEE 754-2019: Standard for Floating-Point Arithmetic"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "IEEE 754-2019의 공식 표준 소개에서 이진·십진 부동소수점 형식, 반올림과 예외 처리의 계약 범위를 확인한다. 표준 전문은 구독 또는 구매가 필요하다."
    displayOrder: 1
    relationNote: "IEEE Standards Association의 2019년 발행 상태와 표준 범위를 확인한다. 공개 소개 페이지에 binary32 비트 배치나 세부 반올림 예제의 전문이 실려 있다고 해석하지 않는다."
  - url: "https://docs.oracle.com/cd/E19957-01/806-3568/ncg_math.html"
    title: "Oracle Numerical Computation Guide: IEEE Arithmetic"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Chapter 2의 Single Format과 반올림 규칙에서 binary32 sign·exponent·fraction, subnormal, Infinity, NaN의 구체적인 표현을 확인한다."
    displayOrder: 2
    relationNote: "공개된 Single Format 표와 반올림 설명으로 현재 Concept의 비트·특수값 사례를 검증한다. 이 가이드는 역사적으로 IEEE 754-1985를 설명하므로 2019 개정 표준 전체의 대체 자료는 아니다."
---
# 부동소수점 표현과 반올림(Floating-Point)

정수와 달리 실수는 제한된 비트 안에 모든 값을 정확히 담을 수 없다. IEEE 754의 이진 부동소수점은 값을 **sign, exponent, significand**로 나누어 매우 작은 수부터 매우 큰 수까지 넓은 범위를 표현하는 대신, 많은 값을 가장 가까운 표현 가능한 값으로 근사한다.

개념적으로는 다음과 같은 형태로 볼 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "IEEE 754 부동소수점의 세 구성 요소와 근사식",
  "description": "부동소수점은 부호(sign), 지수(exponent), 유효숫자(significand)를 조합해 넓은 범위의 실수를 근사 표현한다.",
  "params": {
    "rows": [
      {
        "label": "부동소수점 구조",
        "annotation": "value ≈ (-1)^sign × significand × 2^exponent",
        "cells": [
          { "value": "sign", "sublabel": "부호 (+ / -)", "tone": "warning" },
          { "value": "exponent", "sublabel": "2의 거듭제곱 스케일", "span": 2, "tone": "primary" },
          { "value": "significand", "sublabel": "정밀도·유효숫자", "span": 3, "tone": "success" }
        ]
      }
    ]
  }
}
```

### IEEE 754 binary32의 필드 배치

![정규 binary32 표현의 실제 비트와 해석식을 연결합니다.](/learning/computer-architecture/binary32.svg)

*정규 binary32 표현의 실제 비트와 해석식을 연결합니다.*

정규화된 유한수는 `(-1)^sign × 1.fraction × 2^(exponent - 127)`로 해석한다. `exponent`가 0이면 subnormal 또는 0으로 해석하며 숨은 선행 1을 쓰지 않고, 255이면 infinity 또는 NaN을 나타낸다.

문제는 10진수에서 간단한 값이 2진수에서는 유한하게 끝나지 않을 수 있다는 점이다. 대표적으로 0.1은 이진 소수로 정확히 끝나지 않으므로 유한한 부동소수점에 저장할 때 반올림된다. 그래서 연산 결과가 수학의 실수 계산과 완전히 같다고 보장할 수 없다.

또한 표현 가능한 값의 간격은 일정하지 않다. 값의 크기가 커질수록 인접한 부동소수점 값 사이의 간격도 커질 수 있어, 매우 큰 수에 아주 작은 값을 더했을 때 변화가 표현되지 않을 수도 있다.

연산 결과도 다시 유한한 비트에 맞춰 반올림된다. 따라서 부동소수점 덧셈은 일반적인 실수 덧셈과 달리 결합 법칙이 그대로 성립하지 않을 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "부동소수점 덧셈의 연산 순서에 따른 반올림 차이",
  "description": "각 연산 단계마다 유한 비트로 반올림이 일어나므로 묶는 순서에 따라 (a + b) + c와 a + (b + c)의 결과가 달라질 수 있다.",
  "params": {
    "columns": [
      {
        "title": "(a + b) + c 순서",
        "badge": "왼쪽 결합",
        "tone": "primary",
        "items": [
          { "label": "1단계", "value": "a + b 계산 후 유한 정밀도로 반올림" },
          { "label": "2단계", "value": "반올림된 중간값에 c를 더해 다시 반올림" },
          { "label": "특징", "value": "a가 매우 크고 b·c가 작으면 b와 c가 모두 무시될 수 있음", "tone": "warning" }
        ]
      },
      {
        "title": "a + (b + c) 순서",
        "badge": "오른쪽 결합",
        "tone": "success",
        "items": [
          { "label": "1단계", "value": "b + c를 먼저 합산해 유효 크기를 키운 뒤 반올림" },
          { "label": "2단계", "value": "a에 (b + c)를 더해 최종 반올림" },
          { "label": "특징", "value": "작은 값들이 먼저 모여 a와 더할 때 결과에 반영될 수 있음", "tone": "success" }
        ]
      }
    ]
  }
}
```

IEEE 754에는 일반적인 유한수 외에도 `+∞`, `-∞`, `NaN`, subnormal처럼 특수한 표현이 있다. 특히 `NaN`은 유효한 실수 결과가 아닌 상태를 표현하며 일반 숫자와 다른 비교 규칙을 가진다.

이 특성은 부동소수점이 잘못된 표현이라는 뜻이 아니다. 넓은 범위와 효율을 얻는 대신 정밀도가 유한하다는 계약이다. 따라서 계산에서는 **어느 정도의 오차를 허용할지, 반올림이 누적될 수 있는지, 정확한 10진 값이 필요한 문제인지**를 구분해야 한다. 금액처럼 10진 정확성이 중요한 경우에는 이진 부동소수점과 다른 표현을 선택하는 이유가 여기에 있다.
