---
kind: concept
contentKey: computer-architecture.core.cache-organization.index-tag-offset
topicContentKey: computer-architecture.core.cache-organization
slug: index-tag-offset
title: "인덱스·태그·오프셋(Index, Tag and Offset)"
summary: "캐시 용량·라인 크기·연관도에서 세트 수를 구하고 주소 비트를 오프셋·인덱스·태그로 나누는 방법을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2026sp/notes/caches.html"
    title: "Cornell CS 3410 Spring 2026: Caches"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "캐시의 지역성·매핑·쓰기 정책과 평균 접근 시간을 학습한다."
    displayOrder: 1
    relationNote: "Larger Blocks의 tag·index·offset 분할 예제를 확인한다."
---
# 인덱스·태그·오프셋(Index, Tag and Offset)

바이트 주소 지정 메모리와 2의 거듭제곱 크기 캐시를 가정하면 주소를 `tag`, `index`, `offset`으로 나누어 캐시 조회를 이해할 수 있다.

- **offset**: 선택된 캐시 라인 안에서 어느 바이트를 사용할지 고른다.
- **index**: 어느 세트를 확인할지 고른다.
- **tag**: 그 세트에 들어 있는 라인이 요청한 메모리 블록과 같은지 확인한다.

![비트 폭은 실제 필드 크기에 비례하며 해시 인덱싱 등은 생략합니다.](/learning/computer-architecture/address-fields.svg)

*비트 폭은 실제 필드 크기에 비례하며 해시 인덱싱 등은 생략합니다.*

### 먼저 라인 수와 세트 수를 구한다

캐시 용량을 `C`, 라인 크기를 `B`, 연관도를 `A`라고 하면 다음처럼 계산할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "캐시 매개변수에서 주소 비트 폭 계산 흐름",
  "description": "캐시 용량(C), 라인 크기(B), 연관도(A)로부터 전체 라인 수와 세트 수를 순차적으로 계산해 오프셋·인덱스·태그 비트 폭을 결정한다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "lines", "label": "전체 라인 수 = C / B", "badge": "예: 32KiB/64B = 512", "detail": "캐시 용량을 라인 크기로 나누어 총 라인 개수를 구한다.", "tone": "primary" },
      { "id": "sets", "label": "세트 수 = (C / B) / A", "badge": "예: 512 / 4 = 128", "detail": "라인 수를 연관도(way 수)로 나누어 세트 수를 구한다.", "tone": "primary" },
      { "id": "bits", "label": "오프셋·인덱스·태그 분할", "badge": "6b / 7b / 19b", "detail": "log2(B)는 오프셋, log2(세트 수)는 인덱스, 나머지는 태그가 된다.", "tone": "success" }
    ]
  }
}
```

예를 들어 32KiB 캐시, 64-byte 라인, 4-way 캐시라면 전체 라인은 512개이고 세트는 128개다.

64바이트 라인 안의 바이트를 고르려면 6비트가 필요하므로 오프셋은 6비트다. 128개 세트 중 하나를 고르려면 7비트가 필요하므로 인덱스는 7비트다. 32-bit 주소라면 나머지 19비트가 태그가 된다.

### 연관도가 바뀌면 인덱스 폭도 달라진다

같은 용량과 라인 크기에서 연관도를 높이면 한 세트 안의 way 수가 늘고 세트 수는 줄어든다. 그러면 인덱스 비트 수가 줄고 태그 비트 수가 늘어난다.

직접 사상 캐시는 연관도가 1이므로 세트 수와 라인 수가 같다. 완전 연관 캐시는 전체 캐시가 하나의 세트이므로 배치를 위한 인덱스 비트가 없다.

이 계산에서 가장 자주 틀리는 부분은 **전체 라인 수와 세트 수를 혼동하는 것**이다. 또한 실제 CPU의 캐시 인덱싱은 이 교육용 모델보다 복잡할 수 있으므로 이 식은 기본 원리를 이해하기 위한 모델로 사용한다.
