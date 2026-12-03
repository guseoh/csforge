---
kind: concept
contentKey: dsa.core.sequential.doubly-linked-list
topicContentKey: dsa.core.sequential
slug: doubly-linked-list
title: "이중 연결 리스트(Doubly Linked List)"
summary: "prev·next를 함께 유지해 양방향 순회와 known-node 삭제를 지원하는 불변식을 설명한다."
level: 1
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://algs4.cs.princeton.edu/13stacks/"
    title: "Algorithms, 4th Edition: Stacks and Queues"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "스택·큐의 LIFO/FIFO 계약과 배열, 크기 조정 배열, linked-list 구현을 비교한다."
    displayOrder: 1
    relationNote: "1.3절의 연결 리스트 입문과 별도 DoublyLinkedList.java 예제를 구분해 읽는다. 이중 연결 예제의 pre/post 센티널 및 prev/next 연결 갱신을 확인한다."
---
# 이중 연결 리스트(Doubly Linked List)

이중 연결 리스트는 각 노드가 다음 노드를 가리키는 `next`와 이전 노드를 가리키는 `prev`를 함께 저장한다. 그래서 현재 노드를 알고 있다면 양쪽 방향으로 바로 이동할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "이중 연결 리스트의 양방향 링크(prev / next) 구조",
  "description": "각 노드가 이전 노드(prev)와 다음 노드(next) 참조를 모두 보관하므로 현재 노드에서 앞뒤 양방향으로 O(1)에 이동할 수 있습니다.",
  "params": {
    "rows": [
      {
        "label": "이중 연결 노드",
        "annotation": "양 끝은 null로 종료",
        "cells": [
          {
            "value": "null",
            "sublabel": "head.prev",
            "tone": "neutral"
          },
          {
            "value": "A",
            "sublabel": "prev ⇄ next",
            "tone": "primary"
          },
          {
            "value": "B",
            "sublabel": "prev ⇄ next",
            "tone": "primary"
          },
          {
            "value": "C",
            "sublabel": "prev ⇄ next",
            "tone": "primary"
          },
          {
            "value": "D",
            "sublabel": "prev ⇄ next",
            "tone": "primary"
          },
          {
            "value": "null",
            "sublabel": "tail.next",
            "tone": "neutral"
          }
        ]
      }
    ]
  }
}
```

특정 노드 C를 이미 알고 있을 때 C를 삭제하려면 양쪽 이웃 B와 D를 직접 연결하면 된다.

```text
B.next = D
D.prev = B
```

이 link update 자체는 `O(1)`이다. 하지만 삭제할 노드를 인덱스나 value로 먼저 찾아야 한다면 검색에 `O(n)`이 필요하므로, 연결 리스트 삭제를 조건 없이 O(1)이라고 표현하면 안 된다.

양방향 link는 더 강한 불변식을 요구한다. 인접한 B와 C에 대해 `B.next == C`라면 동시에 `C.prev == B`도 일관되게 유지되어야 한다. Insert/delete에서 한쪽 link만 갱신하면 forward와 reverse traversal이 서로 다른 구조를 보게 된다.

센티널(sentinel) 기반 구현에서는 실제 데이터 대신 고정된 `head`·`tail` 노드를 경계에 둘 수 있다. 비어 있을 때는 `head.next = tail`, `tail.prev = head`이고, 첫 삽입과 마지막 삭제도 이웃의 양방향 연결을 갱신하는 일반 연산으로 표현할 수 있다. 센티널 자체는 데이터 노드가 아니므로 순회·크기 계산에 포함하지 않는다.

![센티널은 데이터가 아닌 경계 노드이며 삽입·삭제 후에도 양방향 연결을 유지합니다.](/learning/dsa/doubly-sentinel.svg)

*센티널은 데이터가 아닌 경계 노드이며 삽입·삭제 후에도 양방향 연결을 유지합니다.*

`prev` reference를 추가한 대가로 노드당 메모리 사용과 link update 수는 증가한다. 따라서 **known 노드의 양방향 이동·삭제가 중요한 경우에는 유리하지만, 단순 순차 저장만 필요하다면 추가 pointer 비용까지 고려해야 한다.**
