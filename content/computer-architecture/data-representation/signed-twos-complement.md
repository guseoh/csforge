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

```text
bit pattern : 1111 1111
unsigned    : 255
signed      : -1
```

현대 컴퓨터에서 부호 있는 정수는 보통 **2의 보수(two's complement)** 표현을 사용한다. n-bit 부호 있는 정수의 범위는 다음과 같다.

```text
-2^(n-1)  ~  2^(n-1) - 1
```

8비트라면 `-128 ~ 127`이다. 범위가 양수 쪽보다 음수 쪽에 하나 더 있는 이유는 0을 하나만 표현하면서 전체 2^8개의 패턴을 나누기 때문이다.

```csforge-viz
{"version":2,"family":"bits-memory","preset":"twos-complement","title":"8비트 2의 보수와 덧셈 오버플로","description":"각 비트를 클릭하거나 값을 입력해 부호 있는·없는 해석과 8비트 덧셈 오버플로를 직접 확인한다.","params":{"bits":8,"initialA":127,"initialB":1},"checkpoint":{"prompt":"8비트 2의 보수에서 127(01111111)에 1을 더하면 어떤 값이 되고 왜 오버플로인가?","answer":"10000000(-128)이 된다. 양수 두 개를 더했는데 부호 비트로 올림이 발생해 음수로 뒤집혔으므로 부호 오버플로다."}}
```

음수를 이해하는 쉬운 방법은 해당 양수의 비트를 반전한 뒤 1을 더하는 것이다.

```text
  5  = 0000 0101
반전 = 1111 1010
+ 1  = 1111 1011  → -5
```

이 표현 덕분에 같은 고정 폭 덧셈 회로로 양수와 음수 연산을 자연스럽게 다룰 수 있다. 다만 비트 패턴을 더 넓은 폭으로 옮길 때는 부호 있는 값을 보존하기 위해 상위 비트를 채우는 부호 확장(sign extension)이 필요하다.

```text
8-bit  -1 : 1111 1111
16-bit -1 : 1111 1111 1111 1111
```

중요한 점은 **최상위 비트 하나를 떼어 별도의 부호처럼 읽는 방식이 아니라 전체 비트 패턴이 2의 보수 규칙으로 함께 값을 표현한다는 것**이다. 이 해석 규칙을 알아야 오버플로, 폭 확장, 이진 프로토콜의 정수 필드를 정확히 이해할 수 있다.
