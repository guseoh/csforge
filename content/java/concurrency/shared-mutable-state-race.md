---
kind: concept
contentKey: java.core.concurrency.shared-mutable-state-race
topicContentKey: java.core.concurrency
slug: shared-mutable-state-race
title: "공유 가변 상태와 경합 조건(Race Condition)"
summary: "여러 스레드가 같은 변경 가능한 상태를 읽고 쓸 때 실행 순서에 따라 값이 깨지는 이유와 보호할 상태 경계를 찾는다"
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html"
    title: "Java SE 25 JLS Chapter 17: Threads and Locks"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: shared variable, conflicting access, data race와 Java Memory Model 확인
---
# 공유 가변 상태와 경합 조건(Race Condition)

Thread가 여러 개 존재하는 것만으로 상태가 깨지는 것은 아닙니다. 문제가 되는 지점은 **둘 이상의 스레드가 같은 변경 가능한 상태에 접근하고, 적어도 하나가 그 상태를 쓰며, 필요한 동기화 없이 접근이 겹칠 수 있을 때**입니다.

가장 단순한 예가 `count++`입니다.

```java
class Counter {
    private int count;

    void increment() {
        count++;
    }
}
```

소스에서는 한 줄이지만 의미상으로는 현재 값을 읽고, 1을 더하고, 다시 저장하는 읽기-수정-쓰기(read-modify-write)입니다.

### 같은 이전 값을 읽으면 갱신 하나가 사라질 수 있다

초기값이 0인 상태에서 두 스레드가 다음처럼 겹칠 수 있습니다.

```csforge-viz
{
  "version": 1,
  "type": "java-api-contract",
  "title": "증가를 잃는 가능한 실행",
  "description": "두 작업이 0을 읽고 각각 1을 기록해 최종 1이 되는 가능한 경로입니다. 유일한 실행이나 실제 CPU 명령 수를 뜻하지 않습니다.",
  "example": "lost-update"
}
```

메서드는 두 번 호출됐지만 증가 하나가 사라졌습니다. 이런 결과를 **lost update**라고 부를 수 있습니다. 중요한 것은 `++`라는 문법 자체가 아니라, 여러 단계로 이루어진 갱신 전체가 하나의 원자적 경계로 보호되지 않았다는 점입니다.

### 경쟁 상태(race condition)와 JMM의 데이터 경쟁(data race)을 구분한다

일반적으로 경쟁 상태는 실행 흐름의 상대적인 순서에 따라 프로그램의 올바름이 달라지는 문제를 가리킵니다.

Java Memory Model은 같은 공유 변수에 대한 두 충돌 접근(conflicting access)이 서로 다른 스레드에서 수행되고 happens-before 관계로 정렬되지 않았을 때 **데이터 경쟁(data race)**이 발생한다고 정의합니다. 충돌 접근은 같은 변수에 대한 접근 중 적어도 하나가 쓰기인 경우입니다.

이 구분은 이후 happens-before를 배울 때 중요합니다. 모든 동시성 논리 오류가 반드시 데이터 경쟁 형태인 것은 아니며, 데이터 경쟁이 없다고 해서 업무 불변 조건을 지키기 위한 여러 연산이 자동으로 하나의 원자적 연산이 되는 것도 아닙니다.

### 보호해야 하는 단위는 필드 하나보다 불변 조건일 수 있다

재고가 1개 남았다고 해 보겠습니다.

```java
if (stock > 0) {
    stock--;
}
```

두 스레드가 모두 `stock == 1`을 확인한 뒤 차감하면 "재고는 음수가 되지 않는다"는 규칙이 깨질 수 있습니다. 여기서 보호해야 하는 것은 단순한 `stock` 읽기 한 번이나 쓰기 한 번이 아니라 **확인과 차감을 함께 묶은 상태 전이**입니다.

따라서 동기화 도구를 고르기 전에 어떤 값들이 함께 맞아야 하는지, 어떤 읽기와 쓰기가 하나의 작업으로 보여야 하는지를 먼저 정해야 합니다.

### 공유 자체를 줄이면 경쟁해야 할 상태도 줄어든다

Lock은 중요한 해결책이지만 유일한 해결책은 아닙니다. Immutable 객체를 전달하거나, 작업마다 독립된 상태를 사용하거나, 상태를 한 실행 흐름이 소유하고 다른 스레드는 메시지를 통해 요청하는 구조라면 같은 가변 상태에 대한 경쟁 자체를 줄일 수 있습니다.

동시성 설계에서는 "어떤 lock을 붙일까"보다 **이 상태를 정말 여러 스레드가 함께 수정해야 하는가**를 먼저 묻는 편이 좋습니다.

### 가시성과 원자성은 다른 문제다

한 스레드의 쓰기가 다른 스레드에 올바르게 관찰되는지와, 여러 단계의 갱신 사이에 다른 스레드가 끼어들 수 없는지는 별개의 질문입니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "동시성에서 가시성·순서 보장과 원자성의 구분",
  "description": "다른 스레드의 쓰기를 올바르게 관찰하는 문제(가시성·순서)와 여러 갱신 단계를 끼어들기 없이 묶는 문제(원자성)는 별도로 판단해야 합니다.",
  "params": {
    "columns": [
      {
        "title": "가시성 / 순서 보장",
        "badge": "Visibility & Ordering",
        "tone": "primary",
        "items": [
          {
            "label": "핵심 질문",
            "value": "한 스레드의 write를 다른 스레드가 어떤 규칙으로 관찰하는가"
          }
        ]
      },
      {
        "title": "원자성",
        "badge": "Atomicity",
        "tone": "warning",
        "items": [
          {
            "label": "핵심 질문",
            "value": "여러 단계를 하나의 분할 불가능한 상태 전이로 다뤄야 하는가"
          }
        ]
      }
    ]
  }
}
```

그래서 `volatile int count`는 `count++` 전체를 원자적 increment로 만들지 않습니다. 이후의 `volatile`, `synchronized`, 원자적 클래스는 각각 이 두 문제를 어떤 범위에서 해결하는지 구분해서 배워야 합니다.

동시성 버그를 분석할 때는 공유되는 가변 상태를 찾고, 한 줄 연산을 실제 읽기/compute/쓰기 단계로 풀어 본 뒤, 어떤 interleaving에서 불변 조건이 깨지는지 그려 보세요. 해결책은 그 다음에 선택해야 합니다.
