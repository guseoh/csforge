---
kind: concept
contentKey: computer-architecture.core.data-representation.fixed-width-overflow
topicContentKey: computer-architecture.core.data-representation
slug: fixed-width-overflow
title: "고정 폭 산술과 오버플로(Fixed-Width Arithmetic and Overflow)"
summary: "n-bit 레지스터에 저장할 수 있는 범위를 넘어선 산술 결과가 어떤 비트 패턴으로 남는지와 부호 유무에 따른 오버플로를 구분한다."
level: 1
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2011sp/lecture/03-numbers-and-arithmetic-i-g.pdf"
    title: "Cornell CS 3410 Spring 2011: Numbers and Arithmetic"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "고정 폭 가산기와 2의 보수 오버플로 검출을 확인한다."
    displayOrder: 1
    relationNote: "pp. 33, 38–43의 고정 폭 결과·carry-out·부호 있는 overflow를 비교한다. 언어별 overflow 계약과 구분한다."
---
# 고정 폭 산술과 오버플로(Fixed-Width Arithmetic and Overflow)

수학의 정수는 필요하면 계속 큰 값을 표현할 수 있지만 레지스터에는 정해진 비트 수만 저장할 수 있다. 그래서 n-bit 연산의 결과가 표현 가능한 범위를 넘으면 수학적 결과 전체를 그대로 보존할 수 없다.

8-bit 부호 없는 정수는 `0 ~ 255`를 표현한다. 따라서 다음 덧셈의 수학적 결과는 256이지만 8비트에 남길 수 있는 낮은 8개의 비트는 모두 0이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "8비트 부호 없는 정수 덧셈(255 + 1)의 Wraparound",
  "description": "수학적 합은 256이지만 9번째 비트(carry-out)가 8비트 레지스터 밖으로 밀려나 하위 8비트 0000 0000(0)만 남는다.",
  "params": {
    "rows": [
      {
        "label": "피연산자 A (255)",
        "annotation": "0xFF",
        "cells": [
          { "value": "-", "sublabel": "carry" },
          { "value": "1111", "sublabel": "상위 니블", "tone": "primary" },
          { "value": "1111", "sublabel": "하위 니블", "tone": "primary" }
        ]
      },
      {
        "label": "피연산자 B (+1)",
        "annotation": "0x01",
        "cells": [
          { "value": "-", "sublabel": "carry" },
          { "value": "0000", "sublabel": "상위 니블" },
          { "value": "0001", "sublabel": "하위 니블", "tone": "primary" }
        ]
      },
      {
        "label": "8-bit 결과 (0)",
        "annotation": "수학적 합 256 → 8비트 잔존값 0",
        "cells": [
          { "value": "1", "sublabel": "잘린 carry", "tone": "danger" },
          { "value": "0000", "sublabel": "남은 상위 4b", "tone": "warning" },
          { "value": "0000", "sublabel": "남은 하위 4b", "tone": "warning" }
        ],
        "groups": [
          { "label": "8-bit 레지스터 저장값 (0)", "start": 1, "span": 2, "tone": "warning" }
        ]
      }
    ]
  }
}
```

이처럼 고정 폭의 부호 없는 산술은 낮은 n비트만 보면 modulo 2^n 연산처럼 동작한다. 흔히 wraparound라고 부르는 현상이다.

부호 있는 2의 보수에서는 오버플로를 판단하는 기준이 다르다. 8-bit 부호 있는 정수의 범위는 `-128 ~ 127`이므로 `127 + 1`의 비트 결과 `1000 0000`은 부호 있는 해석에서 -128이 된다. 수학적 결과 128을 표현할 수 없기 때문에 부호 있는 범위를 벗어난 것이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "8비트 2의 보수 덧셈(127 + 1)의 부호 오버플로",
  "description": "양수 최댓값 127에 1을 더하면 최상위 비트가 1로 바뀌어 2의 보수 규칙상 -128로 해석되는 부호 오버플로가 발생한다.",
  "params": {
    "rows": [
      {
        "label": "127 (0x7F)",
        "annotation": "8-bit signed 최댓값",
        "cells": [
          { "value": "0", "sublabel": "부호 비트", "tone": "success" },
          { "value": "111", "sublabel": "상위 3비트", "tone": "primary" },
          { "value": "1111", "sublabel": "하위 4비트", "tone": "primary" }
        ]
      },
      {
        "label": "+ 1 (0x01)",
        "annotation": "양수 1 추가",
        "cells": [
          { "value": "0", "sublabel": "부호 비트", "tone": "success" },
          { "value": "000", "sublabel": "상위 3비트" },
          { "value": "0001", "sublabel": "하위 4비트", "tone": "primary" }
        ]
      },
      {
        "label": "-128 (0x80)",
        "annotation": "양수 + 양수 → 음수로 반전",
        "cells": [
          { "value": "1", "sublabel": "부호 반전", "tone": "danger" },
          { "value": "000", "sublabel": "상위 3비트", "tone": "warning" },
          { "value": "0000", "sublabel": "하위 4비트", "tone": "warning" }
        ]
      }
    ]
  }
}
```

CPU ISA에 따라 carry나 overflow 상태를 플래그로 제공할 수 있지만, **오버플로가 일어났다고 하드웨어가 항상 자동 예외를 발생시키는 것은 아니다.** 명령어 계약과 그 결과를 사용하는 소프트웨어의 규칙을 별도로 봐야 한다.

따라서 고정 폭 산술에서는 계산 전에 필요한 범위를 확인하거나 더 넓은 표현으로 계산해야 할 수 있다. 핵심은 **수학적 결과와 레지스터에 실제로 남는 n-bit 결과를 분리해서 보는 것**이다.
