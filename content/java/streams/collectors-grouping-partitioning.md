---
kind: concept
contentKey: java.core.streams.collectors-grouping-partitioning
topicContentKey: java.core.streams
slug: collectors-grouping-partitioning
title: "Collector로 그룹화·분할하기"
summary: "Stream 결과를 List·Map 같은 컨테이너에 모으고 groupingBy와 partitioningBy로 분류 결과 구조를 설계한다"
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/stream/Collectors.html"
    title: "Java SE 25 API: Collectors"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: groupingBy, partitioningBy, downstream collector 계약 확인
---
# Collector로 그룹화·분할하기

Stream에서 원소를 변환한 뒤 최종 결과를 `List`, `Set`, `Map` 같은 구조로 모아야 할 때 `collect`와 `Collectors`를 사용합니다.

```java
List<Long> ids = orders.stream()
        .map(Order::id)
        .collect(Collectors.toList());
```

중요한 점은 외부에 만든 가변 List를 `forEach` 안에서 수정하기보다 **파이프라인의 최종 결과로 수집 의도를 표현**할 수 있다는 것입니다.

### groupingBy는 같은 키를 가진 값을 묶는다

```java
Map<OrderStatus, List<Order>> byStatus = orders.stream()
        .collect(Collectors.groupingBy(Order::status));
```

결과는 상태마다 여러 주문을 가진 Map입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "memory-layout",
  "title": "Collectors.groupingBy 상태별 주문 그룹화 결과",
  "description": "groupingBy(Order::status)는 각 주문 상태를 키로 삼아 해당 상태에 속하는 주문들을 리스트로 묶은 Map을 생성합니다.",
  "params": {
    "rows": [
      {
        "label": "READY",
        "annotation": "2건 그룹화",
        "cells": [
          {
            "value": "Order1",
            "tone": "primary"
          },
          {
            "value": "Order4",
            "tone": "primary"
          }
        ]
      },
      {
        "label": "PAID",
        "annotation": "1건 그룹화",
        "cells": [
          {
            "value": "Order2",
            "tone": "success"
          }
        ]
      },
      {
        "label": "CANCELLED",
        "annotation": "1건 그룹화",
        "cells": [
          {
            "value": "Order3",
            "tone": "danger"
          }
        ]
      }
    ]
  }
}
```

후속 수집기(downstream collector)를 사용하면 각 그룹에서 다시 개수나 합계를 계산할 수 있습니다.

```java
Map<OrderStatus, Long> counts = orders.stream()
        .collect(Collectors.groupingBy(
                Order::status,
                Collectors.counting()
        ));
```

### partitioningBy는 boolean 두 그룹이다

```java
Map<Boolean, List<Order>> partition = orders.stream()
        .collect(Collectors.partitioningBy(Order::isPaid));
```

`groupingBy`가 여러 키를 만들 수 있는 일반 분류라면 `partitioningBy`는 조건 함수 결과 `true/false` 두 그룹으로 나누는 용도입니다. 입력이 비어 있거나 한쪽 조건을 만족하는 원소가 없어도 두 키가 모두 존재하며, 위 오버로드에서는 해당 값이 빈 List입니다. 반면 `groupingBy`는 입력에서 한 번도 나타나지 않은 키의 그룹을 자동으로 만들지 않습니다.

### 결과 Map의 구체 구현을 함부로 가정하지 않는다

`groupingBy` 결과가 항상 `HashMap`이고 순서가 특정 방식이라고 코드가 의존하면 안 됩니다. 필요한 Map 구현이나 정렬이 있다면 해당 overload에서 명시적으로 공급해야 합니다. `Collectors.toList()`도 결과 List의 구체 타입·변경 가능성·스레드 안전성을 보장하지 않습니다. 수정 가능한 ArrayList가 필요하다면 `Collectors.toCollection(ArrayList::new)`를 사용하고, 변경할 수 없는 List가 목적이라면 `Stream.toList()`의 계약을 선택합니다.

### 너무 복잡한 수집기는 loop보다 읽기 어려울 수 있다

다단계 grouping, 매핑, reducing을 한 표현식에 모두 넣으면 타입을 추적하기 힘들 수 있습니다. 수집기를 변수로 분리하거나 일반 반복문이 더 명확한 경우도 있습니다.

### 문제를 풀 때 결과 타입을 먼저 쓴다

`groupingBy` 문제에서 가장 먼저 `Map<K, List<T>>`인지 `Map<K, Long>`인지 적어 보세요. 후속 수집기가 바뀌면 Map의 값 타입도 바뀝니다. **분류 기준 키와 그룹 안에서 무엇을 모을지**를 분리하면 쉽게 이해할 수 있습니다.
