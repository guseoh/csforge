---
kind: concept
contentKey: dsa.core.trees.balanced-tree-motivation
topicContentKey: dsa.core.trees
slug: balanced-tree-motivation
title: "균형 트리의 필요성"
summary: "편향된 BST가 선형화되는 문제와 balance의 목적을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://algs4.cs.princeton.edu/33balanced/"
    title: "Algorithms, 4th Edition: Balanced Search Trees"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "균형 검색 트리의 높이 보장과 회전이 정렬 불변식을 보존하는 방식을 확인한다."
    displayOrder: 1
---
# 균형 트리의 필요성

BST는 ordering 불변식으로 올바른 검색 방향을 정하지만, 높이가 작다는 보장은 하지 않는다. 예를 들어 오름차순 key를 차례로 insert하면 한쪽 자식만 이어지는 구조가 될 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "오름차순 삽입으로 한쪽으로 치우친 편향 BST",
  "description": "균형 조정 없이 1, 2, 3, 4를 오름차순으로 삽입하면 오른쪽 자식만 이어지는 선형 구조가 되어 탐색 높이가 O(n)으로 악화됩니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "n1",
        "label": "노드 1 (루트)",
        "detail": "왼쪽 자식 없음 → 오른쪽 자식 2",
        "tone": "warning"
      },
      {
        "id": "n2",
        "label": "노드 2",
        "detail": "왼쪽 자식 없음 → 오른쪽 자식 3",
        "tone": "warning"
      },
      {
        "id": "n3",
        "label": "노드 3",
        "detail": "왼쪽 자식 없음 → 오른쪽 자식 4",
        "tone": "danger"
      },
      {
        "id": "n4",
        "label": "노드 4 (리프)",
        "badge": "높이 = n-1",
        "detail": "연결 리스트와 동일한 O(n) 탐색 비용",
        "tone": "danger"
      }
    ]
  }
}
```

이 경우 높이가 O(n)이므로 search와 insert도 O(n)까지 악화된다. Balancing의 목적은 **ordering을 유지하면서 search/update가 따라가는 경로의 길이를 제한하는 것**이다.

Balanced search tree는 부분 트리 높이, color, rank 같은 추가 불변식을 사용해 한 방향으로 tree가 계속 커지는 것을 제한한다. AVL tree와 red-black tree처럼 구체적인 규칙은 다르지만, 충분히 작은 높이를 유지해 O(log n) 수준의 경로를 보장하려는 목표는 같다.

이 보장을 위해 insert/delete 뒤에는 rotation이나 metadata update 같은 추가 작업이 필요할 수 있다. 즉 단순 BST보다 update 구현이 복잡해지는 대신, 입력 순서가 나빠도 search 경로가 선형으로 무너지는 것을 막는다.

Balance는 tree를 항상 완전한 모양으로 만드는 것이 아니다. 필요한 높이 bound를 유지할 정도의 imbalance는 허용할 수 있으며, 얼마나 엄격하게 균형을 제한하는지는 search 경로 길이와 update 비용 사이의 상충 관계가 된다.
