---
kind: concept
contentKey: java.core.concurrency.atomic-cas
topicContentKey: java.core.concurrency
slug: atomic-cas
title: "Atomic 변수와 CAS"
summary: "CAS가 예상값이 그대로일 때만 갱신하는 원자적 연산이라는 점과 재시도·경쟁·복합 불변 조건의 한계를 이해한다"
level: 3
status: PUBLISHED
displayOrder: 90
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/atomic/AtomicInteger.html"
    title: "Java SE 25 API: AtomicInteger"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: 원자적 갱신과 compareAndSet 계약 확인
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/atomic/package-summary.html"
    title: "Java SE 25 API: java.util.concurrent.atomic"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: 단일 변수의 원자적 갱신 도구가 제공하는 범위 확인
---
# Atomic 변수와 CAS

`volatile int count`는 쓰는 쪽과 읽는 쪽 사이의 가시성·순서 관계를 다룰 수 있지만 `count++` 전체를 원자적 증가 연산으로 만들지는 않습니다. 하나의 값에 대해 **현재 상태를 확인하고 조건이 맞을 때만 원자적으로 갱신**해야 한다면 `AtomicInteger` 같은 원자적 API를 사용할 수 있습니다.

그 배경에 있는 대표적인 연산이 비교 후 설정(compare-and-set, CAS)입니다.

### CAS는 예상값과 현재 값이 같을 때만 갱신한다

```java
AtomicInteger count = new AtomicInteger(0);
boolean changed = count.compareAndSet(0, 1);
```

`compareAndSet(expectedValue, newValue)`는 현재 값이 `expectedValue`와 같을 때만 값을 `newValue`로 원자적으로 바꾸고 성공 여부를 반환합니다.

```csforge-viz
{
  "version": 1,
  "type": "java-api-contract",
  "title": "CAS의 성공·실패·재시도",
  "description": "같은 expected를 준비한 두 작업 중 A가 성공하면 B는 실패합니다. B는 최신 값을 읽고 재계산해 다시 시도합니다.",
  "example": "cas-retry"
}
```

Java SE 25 `AtomicInteger`의 `compareAndSet`은 이 조건부 변경 자체가 원자적이라고 계약하고, 메모리 효과는 `VarHandle.compareAndSet`에 정의된 의미론을 따릅니다.

### 경쟁에서 졌다면 실패 결과를 보고 다시 계산할 수 있다

두 스레드가 모두 0을 읽었다고 해 보겠습니다.

B의 실패는 예외 상황이라기보다 **내가 읽은 이후 다른 스레드가 값을 먼저 바꿨다**는 경쟁 결과입니다. 현재 값을 다시 읽고 새 결과를 계산해 재시도할 수 있습니다.

```java
int increment() {
    for (;;) {
        int current = count.get();
        int next = current + 1;

        if (count.compareAndSet(current, next)) {
            return next;
        }
    }
}
```

실제 단순 증가는 이미 `incrementAndGet()` 같은 API가 제공하므로 직접 CAS 반복문을 구현할 필요가 없습니다. 이 코드는 재시도 구조를 이해하기 위한 예입니다.

### 갱신 함수는 재실행될 수 있다

`updateAndGet`, `getAndUpdate` 같은 원자적 API도 내부 경쟁 때문에 갱신 함수를 여러 번 적용할 수 있습니다. 공식 API가 갱신 함수를 부수 효과 없이 작성하라고 설명하는 이유가 여기에 있습니다.

```java
count.updateAndGet(current -> current + 1);
```

함수 안에서 이메일 발송이나 외부 상태 변경 같은 부수 효과를 수행하면 CAS 재시도 때문에 그 작업이 여러 번 실행될 수 있습니다.

### CAS 연산과 lock-free 알고리즘은 같은 말이 아니다

CAS를 사용하면 잠금을 직접 획득하지 않는 갱신 알고리즘을 만들 수 있지만, **CAS를 한 번 썼다는 사실만으로 전체 알고리즘이 lock-free 또는 wait-free라고 증명되는 것은 아닙니다.** 이 용어들은 전체 알고리즘의 진행 보장(progress guarantee)을 설명합니다.

경쟁이 낮을 때는 CAS 실패가 드물 수 있지만, 많은 스레드가 같은 값에 몰리면 다음처럼 반복 재시도가 생길 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "높은 경쟁 상황에서 CAS 재시도 루프",
  "description": "다수 스레드가 같은 원자적 변수를 동시에 갱신하려 하면 CAS가 반복 실패하며 다시 읽고 시도하는 스핀 경쟁이 커질 수 있습니다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      {
        "id": "r1",
        "label": "현재 값 읽기",
        "tone": "neutral"
      },
      {
        "id": "f1",
        "label": "CAS 실패",
        "detail": "다른 스레드가 먼저 갱신",
        "tone": "warning"
      },
      {
        "id": "r2",
        "label": "새 값 다시 읽기",
        "tone": "neutral"
      },
      {
        "id": "f2",
        "label": "CAS 재실패 반복",
        "badge": "경쟁 심화",
        "detail": "CPU 사이클 소모 증가",
        "tone": "danger"
      }
    ]
  }
}
```

따라서 "CAS는 잠금보다 항상 빠르다"는 규칙도 없습니다. 경쟁 정도와 작업 크기, 전체 알고리즘을 실제로 봐야 합니다.

### Atomic 변수 하나의 원자성을 여러 상태의 트랜잭션으로 확대하지 않는다

```java
AtomicInteger available;
AtomicInteger reserved;
```

각 변수의 개별 원자적 연산이 안전하다고 해서 다음 불변 조건이 하나의 원자적 상태 전이로 보호되는 것은 아닙니다.

```text
reserved <= available
```

관련 값을 하나의 불변 상태로 묶고 `AtomicReference<State>` 전체를 조건부 교체하거나, 같은 잠금 안에서 여러 값을 변경하는 방식처럼 **불변 조건 전체를 하나의 동기화 경계**에 넣어야 할 수 있습니다.

### ABA는 CAS가 상태 변화의 이력을 기억하지 않는다는 한계를 보여 준다

CAS는 비교 시점의 현재 값과 예상값이 같은지를 봅니다. 값이 `A → B → A`로 바뀌었다면 마지막 값만 비교하는 CAS는 중간 변경이 있었다는 사실을 알지 못할 수 있습니다. 이를 ABA 문제라고 부릅니다.

모든 코드가 ABA 대응을 직접 구현해야 하는 것은 아닙니다. 다만 CAS가 "내가 본 뒤 아무 변화도 없었다"를 항상 의미하는 것은 아니라는 점을 보여 줍니다. 알고리즘에서 중간 변경 여부가 중요하다면 버전(version)이나 스탬프(stamp) 같은 추가 상태가 필요할 수 있습니다.

Atomic API를 선택할 때는 **보호하려는 것이 하나의 독립 값인지, 갱신이 재시도되어도 안전한지, 경쟁이 어느 정도인지, 여러 값 사이의 불변 조건이 따로 존재하는지**를 확인하세요. CAS는 강력한 조건부 원자적 갱신 연산이지만 동시성 설계 전체를 대신하는 것은 아닙니다.
