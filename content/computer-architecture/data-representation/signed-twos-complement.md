---
kind: concept
contentKey: computer-architecture.core.data-representation.signed-twos-complement
topicContentKey: computer-architecture.core.data-representation
slug: signed-twos-complement
title: "부호 있는 정수와 2의 보수(Signed and Two's Complement)"
summary: "같은 고정 폭 비트 패턴을 부호 유무에 따라 다르게 해석할 수 있으며 2의 보수가 음수를 표현하는 방식을 이해한다."
level: 1
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/numbers.html"
    title: "Cornell CS 3410 Spring 2026: From Switches to Numbers"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "비트·진법 변환과 2의 보수 표현을 학습한다."
    displayOrder: 1
    relationNote: "Two’s Complement의 음수 자릿값·범위·비트 반전을 확인한다."
---
# 부호 있는 정수와 2의 보수(Signed and Two's Complement)

메모리에 저장된 비트 패턴 자체에는 `양수`, `음수`라는 꼬리표가 붙어 있지 않다. 같은 비트들을 어떤 규칙으로 해석하느냐에 따라 값이 달라진다.

예를 들어 8-bit `1111 1111`은 부호 없는 정수로 해석하면 255이고, 2의 보수 부호 있는 정수로 해석하면 -1이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "동일 8비트 패턴(1111 1111)의 부호 유무별 해석 차이",
  "description": "메모리 비트 자체에는 부호 정보가 없으므로 같은 1111 1111도 부호 없는 정수(255)와 2의 보수(-1)로 다르게 해석된다.",
  "params": {
    "columns": [
      {
        "title": "부호 없는 해석 (Unsigned)",
        "badge": "1111 1111 → 255",
        "tone": "primary",
        "items": [
          { "label": "최상위 비트 가중치", "value": "+128 (2^7)" },
          { "label": "해석된 값", "value": "128 + 64 + ... + 1 = 255", "tone": "primary" }
        ]
      },
      {
        "title": "부호 있는 해석 (2의 보수)",
        "badge": "1111 1111 → -1",
        "tone": "warning",
        "items": [
          { "label": "최상위 비트 가중치", "value": "-128 (-2^7)" },
          { "label": "해석된 값", "value": "-128 + 127 = -1", "tone": "warning" }
        ]
      }
    ]
  }
}
```

현대 컴퓨터에서 부호 있는 정수는 보통 **2의 보수(two's complement)** 표현을 사용한다. n-bit 부호 있는 정수의 범위는 다음과 같다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "n비트 2의 보수 표현 범위의 비대칭 구조",
  "description": "2^n개 패턴 중 0을 하나만 사용하므로 음수(-2^(n-1) ~ -1)가 양수(1 ~ 2^(n-1)-1)보다 하나 더 많다.",
  "params": {
    "rows": [
      {
        "label": "n-bit 2의 보수",
        "annotation": "8-bit 예시: -128 ~ 127",
        "cells": [
          { "value": "-2^(n-1)", "sublabel": "음수 최솟값(-128)", "tone": "warning" },
          { "value": "... ~ -1", "sublabel": "음수 구간", "span": 2, "tone": "warning" },
          { "value": "0", "sublabel": "유일한 0", "tone": "neutral" },
          { "value": "1 ~ ...", "sublabel": "양수 구간", "span": 2, "tone": "primary" },
          { "value": "2^(n-1)-1", "sublabel": "양수 최댓값(127)", "tone": "primary" }
        ]
      }
    ]
  }
}
```

8비트라면 `-128 ~ 127`이다. 범위가 양수 쪽보다 음수 쪽에 하나 더 있는 이유는 0을 하나만 표현하면서 전체 2^8개의 패턴을 나누기 때문이다.

```csforge-viz
{"version":2,"family":"bits-memory","preset":"twos-complement","title":"8비트 2의 보수와 덧셈 오버플로","description":"각 비트를 클릭하거나 값을 입력해 부호 있는·없는 해석과 8비트 덧셈 오버플로를 직접 확인한다.","params":{"bits":8,"initialA":127,"initialB":1},"checkpoint":{"prompt":"8비트 2의 보수에서 127(01111111)에 1을 더하면 어떤 값이 되고 왜 오버플로인가?","answer":"10000000(-128)이 된다. 양수 두 개를 더했는데 부호 비트로 올림이 발생해 음수로 뒤집혔으므로 부호 오버플로다."}}
```

음수를 이해하는 쉬운 방법은 해당 양수의 비트를 반전한 뒤 1을 더하는 것이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "양수 5에서 2의 보수 음수 -5를 구하는 단계",
  "description": "양수 5의 8비트 패턴을 모두 반전한 뒤 1을 더하면 2의 보수 표현인 -5(1111 1011)가 된다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "pos", "label": "양수 5 표현", "badge": "0000 0101", "detail": "기준이 되는 8비트 양수 비트 패턴이다.", "tone": "primary" },
      { "id": "inv", "label": "모든 비트 반전", "badge": "1111 1010", "detail": "0은 1로, 1은 0으로 뒤집어 1의 보수를 만든다.", "tone": "warning" },
      { "id": "add1", "label": "1 더하기 (-5 완성)", "badge": "1111 1011", "detail": "1을 더해 2의 보수 -5 패턴을 얻는다.", "tone": "success" }
    ]
  }
}
```

이 표현 덕분에 같은 고정 폭 덧셈 회로로 양수와 음수 연산을 자연스럽게 다룰 수 있다. 다만 비트 패턴을 더 넓은 폭으로 옮길 때는 부호 있는 값을 보존하기 위해 상위 비트를 채우는 부호 확장(sign extension)이 필요하다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "8비트 -1의 16비트 부호 확장(Sign Extension)",
  "description": "부호 있는 음수 -1을 더 넓은 폭으로 옮길 때는 원래 최상위 부호 비트(1)를 새로 늘어난 상위 비트에 복제해 값을 보존한다.",
  "params": {
    "rows": [
      {
        "label": "8-bit -1",
        "annotation": "0xFF",
        "cells": [
          { "value": "1111", "sublabel": "부호 비트=1", "tone": "primary" },
          { "value": "1111", "sublabel": "하위 니블", "tone": "primary" }
        ]
      },
      {
        "label": "16-bit -1",
        "annotation": "0xFFFF (상위 8비트 부호 확장)",
        "cells": [
          { "value": "1111", "sublabel": "부호 복제", "tone": "warning" },
          { "value": "1111", "sublabel": "부호 복제", "tone": "warning" },
          { "value": "1111", "sublabel": "원본 유지", "tone": "primary" },
          { "value": "1111", "sublabel": "원본 유지", "tone": "primary" }
        ],
        "groups": [
          { "label": "부호 확장 비트 (1 채움)", "start": 0, "span": 2, "tone": "warning" },
          { "label": "원래 8비트 패턴", "start": 2, "span": 2, "tone": "primary" }
        ]
      }
    ]
  }
}
```

중요한 점은 **최상위 비트 하나를 떼어 별도의 부호처럼 읽는 방식이 아니라 전체 비트 패턴이 2의 보수 규칙으로 함께 값을 표현한다는 것**이다. 이 해석 규칙을 알아야 오버플로, 폭 확장, 이진 프로토콜의 정수 필드를 정확히 이해할 수 있다.
