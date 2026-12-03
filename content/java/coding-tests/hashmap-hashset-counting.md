---
kind: concept
contentKey: java.core.coding-tests.hashmap-hashset-counting
topicContentKey: java.core.coding-tests
slug: hashmap-hashset-counting
title: "HashMap·HashSet으로 개수 세기"
summary: "빈도 계산과 방문 여부 문제에서 Map·Set의 getOrDefault·merge·add 반환값을 간결하게 활용한다"
level: 1
status: PUBLISHED
displayOrder: 70
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html"
    title: "Java SE 25 API: HashMap"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
    relationNote: getOrDefault·merge를 포함한 Map 동작 확인
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashSet.html"
    title: "Java SE 25 API: HashSet"
    referenceType: OFFICIAL
    language: en
    displayOrder: 2
    relationNote: add·contains와 Set uniqueness 계약 확인
---
# HashMap·HashSet으로 개수 세기

코딩테스트에서는 "각 문자열이 몇 번 등장했는가", "이 좌표를 이미 방문했는가", "서로 다른 값이 몇 개인가" 같은 상태를 자주 저장합니다. 이때 배열 인덱스로 바로 표현하기 어려운 키라면 `HashMap`과 `HashSet`이 구현을 단순하게 해 줍니다.

### 빈도는 키와 count의 쌍으로 저장한다

가장 직관적인 코드는 다음과 같습니다.

```java
Map<String, Integer> counts = new HashMap<>();

for (String word : words) {
    int previous = counts.getOrDefault(word, 0);
    counts.put(word, previous + 1);
}
```

`getOrDefault(word, 0)`은 키가 없을 때 0을 반환합니다. 중요한 점은 **0을 실제 map에 저장하는 것은 아니라는 것**입니다.

```java
int count = counts.getOrDefault("java", 0);
// "java" key가 없었다면 map은 여전히 비어 있을 수 있음
```

### `merge`를 사용하면 누락과 기존 값을 한 번에 표현할 수 있다

```java
for (String word : words) {
    counts.merge(word, 1, Integer::sum);
}
```

의미는 다음처럼 생각할 수 있습니다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Map.merge(key, 1, Integer::sum) 빈도 누적 분기",
  "description": "빈도 집계에서 키가 아직 없으면 초기값 1을 저장하고, 이미 존재하면 기존 count에 1을 더해 새 값으로 갱신합니다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "lookup",
        "label": "Map에서 key 존재 여부 확인",
        "tone": "primary",
        "branches": [
          {
            "label": "1 저장",
            "condition": "key 없음",
            "detail": "최초 등장이므로 카운트 1로 초기화",
            "tone": "neutral"
          },
          {
            "label": "기존 count + 1 저장",
            "condition": "key 있음",
            "detail": "기존 값과 1을 합쳐 새 값으로 갱신",
            "tone": "success"
          }
        ]
      },
      {
        "id": "done",
        "label": "갱신된 빈도 Map 유지",
        "tone": "success"
      }
    ]
  }
}
```

이 코드는 count에 null을 저장하지 않는다는 전제입니다. 기존 값이 null이면 merge는 1을 그대로 저장하고, 일반 병합 함수가 null을 반환하면 해당 매핑을 삭제합니다. 반면 getOrDefault는 키가 존재하면서 값이 null이면 기본값 0을 대신 주지 않아 int로 받을 때 언박싱 예외가 날 수 있습니다. 빈도 Map에는 null이 들어오지 않는 정책을 유지하고 최대 개수에 맞는 숫자 타입을 선택합니다.

### 방문 여부만 필요하면 Set이 더 직접적이다

```java
Set<Long> visited = new HashSet<>();

if (!visited.contains(id)) {
    visited.add(id);
    process(id);
}
```

`add`의 반환값을 사용하면 한 번에 표현할 수 있습니다.

```java
if (visited.add(id)) {
    process(id); // 실제로 새 값이 추가된 경우에만 실행
}
```

Set에 이미 같은 값이 있다면 `add`는 false를 반환합니다. "처음 방문했을 때만 처리" 같은 코드에 유용합니다.

### Map이 필요한지 Set이면 충분한지 구분한다

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "Set과 Map 선택 기준 비교",
  "description": "원소의 존재 여부나 중복 제거만 필요하면 Set으로 충분하고, 각 키에 빈도·점수·위치 같은 부가 값을 연결해야 할 때 Map을 선택합니다.",
  "params": {
    "columns": [
      {
        "title": "Set 선택",
        "badge": "key만 필요",
        "tone": "primary",
        "items": [
          {
            "label": "방문 여부",
            "value": "visited 상태 기록"
          },
          {
            "label": "중복 제거",
            "value": "고유 원소 집합 유지"
          },
          {
            "label": "소속 검사",
            "value": "membership 확인"
          }
        ]
      },
      {
        "title": "Map 선택",
        "badge": "key + value 필요",
        "tone": "success",
        "items": [
          {
            "label": "빈도 집계",
            "value": "원소별 등장 횟수 저장"
          },
          {
            "label": "점수 매핑",
            "value": "키별 누적 점수 관리"
          },
          {
            "label": "위치 추적",
            "value": "키의 마지막 인덱스 기록"
          }
        ]
      }
    ]
  }
}
```

모든 문제를 `Map<K, Boolean>`로 구현할 수는 있지만 값이 단순 포함 여부라면 Set이 의미를 더 잘 보여 줍니다.

### 순회 순서를 기대하지 않는다

`HashMap`과 `HashSet`은 입력 순서나 정렬 순서를 기본 계약으로 제공하지 않습니다.

출력이 정렬되어야 한다면:

- 키를 별도 List에 모아 정렬
- `TreeMap`/`TreeSet` 같은 정렬 컬렉션이 요구에 맞는지 검토
- 입력 순서 보존이 필요하면 다른 컬렉션을 선택

등을 고려합니다.

"내 PC에서 넣은 순서대로 나왔다"는 테스트 결과를 계약으로 생각하면 안 됩니다.

### 동등성이 키 의미를 결정한다

문자열이나 record처럼 키의 `equals/hashCode`가 올바르게 정의되어야 map/집합이 같은 키를 같은 값으로 판단합니다.

Mutable 객체를 키로 넣은 뒤 동등성에 사용되는 필드를 바꾸면 조회가 깨질 수 있습니다. 코딩테스트에서 사용자 정의 키를 만들 때 record를 활용하면 값 기반 동등성을 간결하게 만들 수 있는 경우가 있습니다.

```java
record Position(int row, int col) { }
Set<Position> visited = new HashSet<>();
```

### 문제를 풀 때 확인할 것

1. 필요한 상태가 포함 여부인지 키-값인지 구분합니다.
2. 빈도 count의 초기값이 무엇인지 정합니다.
3. `getOrDefault`가 값을 자동 저장한다고 착각하지 않습니다.
4. `Set.add`의 반환값을 활용할 수 있는지 봅니다.
5. HashMap/HashSet 순회 순서를 정답 출력에 사용하고 있지 않은지 확인합니다.

### 자주 헷갈리는 부분

- `getOrDefault`는 누락된 키를 map에 삽입하지 않습니다.
- `HashSet.add`는 새 원소가 실제로 추가됐는지 boolean으로 알려 줍니다.
- HashMap/HashSet의 순회 순서는 정렬이나 입력 순서를 보장하지 않습니다.
- 일반 HashMap을 여러 스레드가 공유한다고 개수 세기 연산이 자동으로 스레드 안전해지는 것은 아닙니다.

### 학습 후 스스로 설명해 보기

빈도 계산처럼 키마다 값이 필요하면 HashMap, 방문 여부나 중복 제거처럼 포함 여부만 필요하면 HashSet이 자연스럽습니다. `getOrDefault`와 `merge`로 빈도 계산을 간단히 작성할 수 있고 `Set.add`의 반환값으로 처음 방문 여부를 바로 판단할 수 있습니다. 순회 순서는 보장되지 않으므로 출력 순서가 필요하면 별도 정렬이나 다른 컬렉션을 선택해야 합니다.
