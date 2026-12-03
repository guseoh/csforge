---
kind: concept
contentKey: computer-architecture.core.data-representation.binary-hex
topicContentKey: computer-architecture.core.data-representation
slug: binary-hex
title: "2진수와 16진수(Binary and Hexadecimal)"
summary: "같은 비트 패턴을 2진수와 16진수로 읽는 방법과 고정된 폭을 함께 보는 이유를 이해한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/numbers.html"
    title: "Cornell CS 3410 Spring 2026: From Switches to Numbers"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "비트·진법 변환과 2의 보수 표현을 학습한다."
    displayOrder: 1
    relationNote: "Binary Numbers와 Some Important Bases의 진법·자릿값을 확인한다."
---
# 2진수와 16진수(Binary and Hexadecimal)

하드웨어의 레지스터와 메모리에 저장되는 값은 결국 비트 패턴이다. 2진수는 각 비트를 그대로 보여 주기 때문에 구조를 이해하기에는 좋지만, 비트 수가 많아지면 사람이 읽고 비교하기 어렵다. 그래서 낮은 수준의 주소, 기계어, 마스크를 볼 때는 같은 값을 16진수로 표현하는 경우가 많다.

16진수 한 자리는 정확히 4개의 비트와 대응한다.

```csforge-viz
{
  "version": 2,
  "family": "bits-memory",
  "preset": "binary-hex",
  "title": "2진수 4비트(니블)와 16진수 자릿값 대응",
  "description": "각 비트를 클릭해 0/1을 바꾸면 4비트 묶음별 16진수 자릿값과 부호 없는·부호 있는 정수 해석이 즉시 바뀐다.",
  "params": {
    "width": 8,
    "initialValue": 167,
    "presets": [
      { "label": "0xA7 (예제)", "value": 167, "width": 8 },
      { "label": "0xFF (해석 비교)", "value": 255, "width": 8 },
      { "label": "0x03 (8-bit)", "value": 3, "width": 8 },
      { "label": "0x0003 (16-bit)", "value": 3, "width": 16 }
    ]
  },
  "checkpoint": {
    "prompt": "8-bit 패턴 1111 1111(0xFF)을 부호 없는 정수와 2의 보수 부호 있는 정수로 각각 해석하면 어떤 값이 되는가?",
    "answer": "부호 없는 정수는 255, 2의 보수 부호 있는 정수는 -1이다. 16진수 표기 자체는 해석 규칙을 담지 않는다."
  }
}
```

이 변환은 값 자체를 바꾸는 연산이 아니다. 같은 비트 패턴을 사람이 읽기 쉬운 표기로 바꾸는 것이다. 그래서 `0xFF`와 `1111 1111`은 8-bit 패턴을 서로 다른 방식으로 적은 것이다.

다만 **표기와 해석은 구분**해야 한다. `1111 1111`이라는 8개의 비트를 부호 없는 정수로 해석하면 255이고, 2의 보수 부호 있는 정수로 해석하면 -1이다. 16진수 표기만 보고 부호 있는 값인지 부호 없는 값인지 알 수는 없다.

폭도 중요하다. 값만 보면 `0x03`과 `0x0003`은 같은 정수 3을 나타낼 수 있지만, 8-bit 필드와 16-bit 필드는 메모리나 전송 형식에서 차지하는 크기가 다르다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "같은 값 3의 8-bit vs 16-bit 메모리 폭 비교",
  "description": "값은 같아도 고정 폭(1 byte vs 2 bytes)이 다르면 메모리와 전송 프레임에서 차지하는 공간과 상위 패딩 비트가 달라진다.",
  "params": {
    "rows": [
      {
        "label": "8-bit 필드",
        "annotation": "0x03 (1 byte)",
        "cells": [
          { "value": "0000", "sublabel": "상위 니블" },
          { "value": "0011", "sublabel": "하위 니블", "tone": "primary" }
        ],
        "groups": [
          { "label": "1 byte (8 bits)", "start": 0, "span": 2, "tone": "primary" }
        ]
      },
      {
        "label": "16-bit 필드",
        "annotation": "0x0003 (2 bytes)",
        "cells": [
          { "value": "0000", "sublabel": "상위 바이트" },
          { "value": "0000", "sublabel": "상위 바이트" },
          { "value": "0000", "sublabel": "하위 바이트" },
          { "value": "0011", "sublabel": "하위 바이트", "tone": "success" }
        ],
        "groups": [
          { "label": "Byte 1 (0x00)", "start": 0, "span": 2, "tone": "neutral" },
          { "label": "Byte 0 (0x03)", "start": 2, "span": 2, "tone": "success" }
        ]
      }
    ]
  }
}
```

따라서 낮은 수준의 데이터를 읽을 때는 **비트 패턴의 값뿐 아니라 몇 비트 폭인지, 부호를 어떤 규칙으로 해석하는지**를 함께 확인해야 한다. 16진수는 이 비트 패턴을 짧고 명확하게 읽기 위한 표현 도구다.
