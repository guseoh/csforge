---
kind: concept
contentKey: dsa.core.stack-queue-deque.stack
topicContentKey: dsa.core.stack-queue-deque
slug: stack
title: "스택(Stack)"
summary: "push·pop의 LIFO 불변식이 최근 상태를 먼저 꺼내는 문제에 적합한 이유를 설명한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://algs4.cs.princeton.edu/13stacks/"
    title: "Algorithms, 4th Edition: Stacks and Queues"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "스택·큐의 LIFO/FIFO 계약과 배열, 크기 조정 배열, linked-list 구현을 비교한다."
    displayOrder: 1
---
# 스택(Stack)

스택은 `push`로 한쪽 끝인 top에 원소를 추가하고 `pop`으로 top 원소를 제거하는 LIFO(Last In, First Out) 자료구조다. 가장 나중에 들어온 원소가 가장 먼저 나온다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "스택(Stack)의 LIFO 입출력 구조",
  "description": "A, B, C 순서로 top에 push하면 가장 나중에 들어온 C가 top에 놓이며, pop을 호출할 때 C, B 순으로 역순 제거됩니다.",
  "params": {
    "rows": [
      {
        "label": "Stack (LIFO)",
        "annotation": "1차 pop → C, 2차 pop → B",
        "cells": [
          {
            "value": "A",
            "sublabel": "bottom",
            "tone": "neutral"
          },
          {
            "value": "B",
            "sublabel": "2차 pop",
            "tone": "primary"
          },
          {
            "value": "C",
            "sublabel": "top (1차 pop)",
            "tone": "success"
          }
        ]
      }
    ]
  }
}
```

핵심 불변식은 현재 저장된 원소 중 **가장 최근에 push된 원소가 다음 pop 대상**이라는 것이다. 배열로 구현한다면 `size`가 live range를 나타내고 `size - 1`이 top이 될 수 있다. Linked structure라면 head를 top으로 사용해 같은 추상 연산을 구현할 수 있다.

이 LIFO 순서는 최근 선택부터 되돌려야 하는 문제와 잘 맞는다. 괄호 검사는 가장 최근에 열린 괄호가 먼저 닫혀야 하고, iterative DFS는 최근에 발견한 탐색 후보를 먼저 꺼내 깊은 방향으로 진행할 수 있다.

Empty 스택에서 pop이나 peek를 수행할 수 없으므로 empty 상태도 연산 contract의 일부다. **스택을 선택하는 기준은 최근 상태를 먼저 처리해야 한다는 문제의 순서와 LIFO 불변식이 일치하는지**다.
