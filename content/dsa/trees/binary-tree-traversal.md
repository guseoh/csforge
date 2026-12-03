---
kind: concept
contentKey: dsa.core.trees.binary-tree-traversal
topicContentKey: dsa.core.trees
slug: binary-tree-traversal
title: "이진 트리 순회(Binary Tree Traversal)"
summary: "preorder·inorder·postorder·level order의 방문 상태를 비교한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://algs4.cs.princeton.edu/32bst/"
    title: "Algorithms, 4th Edition: Binary Search Trees"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "BST 정렬 불변식, 탐색 경로, 순회와 트리 높이가 연산 비용에 미치는 영향을 확인한다."
    displayOrder: 1
    relationNote: "3.2절 BST의 중위 순회(inorder)와 정렬 불변식, Exercises 7의 레벨 순회(level-order) 사례를 읽는다. 일반 이진 트리의 모든 전위·후위 순회를 설명하는 자료로 확대하지 않는다."
---
# 이진 트리 순회(Binary Tree Traversal)

Binary tree traversal은 모든 노드를 방문하되, 노드 자신을 left/right 부분 트리보다 언제 처리하는지에 따라 순서가 달라진다.

![같은 트리라도 노드를 처리하는 시점에 따라 네 가지 방문 순서가 만들어집니다.](/learning/dsa/tree-traversal-orders.svg)

*같은 트리라도 노드를 처리하는 시점에 따라 네 가지 방문 순서가 만들어집니다.*

이 tree의 preorder는 `A B D E C`, inorder는 `D B E A C`, postorder는 `D E B C A`다. Level order는 깊이가 작은 노드부터 방문하므로 `A B C D E`가 된다.

세 가지 depth-first traversal은 재귀 구조에서 처리 위치만 바뀐다고 볼 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "이진 트리 DFS 순회 3종 방문 순서 비교",
  "description": "전위·중위·후위 순회는 재귀 구조에서 현재 노드(node)를 방문하는 시점만 왼쪽·오른쪽 서브트리 호출의 앞, 중간, 뒤로 달라집니다.",
  "params": {
    "columns": [
      {
        "title": "전위 순회 (Preorder)",
        "badge": "Root 먼저",
        "tone": "primary",
        "items": [
          {
            "label": "순서",
            "value": "visit(node) → left → right"
          },
          {
            "label": "특징",
            "value": "트리 복제·구조 직렬화에 활용"
          }
        ]
      },
      {
        "title": "중위 순회 (Inorder)",
        "badge": "Root 중간",
        "tone": "success",
        "items": [
          {
            "label": "순서",
            "value": "left → visit(node) → right"
          },
          {
            "label": "특징",
            "value": "BST에서 오름차순 정렬 결과 도출"
          }
        ]
      },
      {
        "title": "후위 순회 (Postorder)",
        "badge": "Root 마지막",
        "tone": "warning",
        "items": [
          {
            "label": "순서",
            "value": "left → right → visit(node)"
          },
          {
            "label": "특징",
            "value": "자식 결과 집계·트리 해제에 활용"
          }
        ]
      }
    ]
  }
}
```

Preorder는 parent를 먼저 처리해야 할 때, postorder는 자식 결과를 모두 얻은 뒤 parent를 처리해야 할 때 자연스럽다. Inorder는 일반 binary tree를 자동으로 정렬하는 방식이 아니라, **BST ordering 불변식이 있을 때** key를 정렬된 순서로 방문한다.

Recursive traversal은 call 스택이 현재 노드와 복귀 위치를 기억한다. Iterative traversal은 이 상태를 explicit 스택에 직접 저장한다. Level order는 같은 깊이의 노드를 먼저 처리해야 하므로 큐를 사용한다.

모든 노드를 한 번씩 방문한다면 시간 복잡도는 O(n)이다. 추가 공간은 traversal 방식과 tree 높이에 따라 달라진다. 특히 skewed tree에서 recursive DFS는 호출 깊이가 O(n)까지 커질 수 있으므로, traversal의 방문 순서와 함께 어떤 상태를 어디에 저장하는지도 이해해야 한다.
