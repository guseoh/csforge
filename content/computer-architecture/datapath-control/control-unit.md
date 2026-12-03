---
kind: concept
contentKey: computer-architecture.core.datapath-control.control-unit
topicContentKey: computer-architecture.core.datapath-control
slug: control-unit
title: "제어 장치(Control Unit)"
summary: "명령어 해독 결과가 ALU 연산·피연산자 선택·메모리 접근·레지스터 쓰기·다음 PC 선택 신호로 이어지는 흐름을 이해한다."
level: 2
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.cs.cornell.edu/courses/cs3410/2011sp/lecture/06-cpu-i-g.pdf"
    title: "Cornell CS 3410 Spring 2011: A Simple CPU"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "교육용 MIPS의 레지스터·ALU·메모리와 제어 경로를 확인한다."
    displayOrder: 1
    relationNote: "pp. 10–15의 instruction decode와 ALU·register 제어 경로를 확인한다."
---
# 제어 장치(Control Unit)

데이터패스에는 ALU, 레지스터 파일, 메모리 인터페이스, 멀티플렉서처럼 여러 구성 요소가 있지만 이들이 항상 같은 방식으로 연결되지는 않는다. **제어 장치는 현재 명령어를 해독해 어떤 경로와 상태 변경을 사용할지 결정하는 신호를 만든다.**

예를 들어 산술 명령과 load 명령은 같은 ALU를 사용할 수 있지만 목적이 다르다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "compare-grid",
  "title": "제어 신호에 따른 ADD와 LOAD 명령어의 경로 차이",
  "description": "제어 장치는 명령어를 해독해 같은 ALU와 데이터패스 위에서 서로 다른 입력 선택과 메모리·레지스터 쓰기 경로를 활성화한다.",
  "params": {
    "columns": [
      {
        "title": "ADD 명령어 제어 경로",
        "badge": "레지스터 연산",
        "tone": "primary",
        "items": [
          { "label": "피연산자 선택", "value": "두 레지스터(rs1, rs2) 값을 ALU 입력으로 선택" },
          { "label": "ALU·메모리", "value": "ALU add 수행, 메모리 접근 비활성화" },
          { "label": "상태 기록", "value": "ALU 결과를 목적지 레지스터에 쓰기(RegWrite)", "tone": "success" }
        ]
      },
      {
        "title": "LOAD 명령어 제어 경로",
        "badge": "메모리 적재",
        "tone": "warning",
        "items": [
          { "label": "피연산자 선택", "value": "베이스 레지스터와 즉시값(immediate)을 ALU 입력으로 선택" },
          { "label": "ALU·메모리", "value": "ALU add로 주소 계산 후 메모리 읽기(MemRead)", "tone": "warning" },
          { "label": "상태 기록", "value": "메모리에서 읽은 데이터를 레지스터에 쓰기(RegWrite)", "tone": "success" }
        ]
      }
    ]
  }
}
```

제어 신호는 이 차이를 데이터패스에 전달한다. 어떤 피연산자를 ALU 입력으로 보낼지, 메모리를 읽거나 쓸지, 레지스터 쓰기를 허용할지, 다음 PC를 어디에서 가져올지를 선택한다.

### 계산 결과가 있어도 상태 반영은 별도다

ALU가 올바른 값을 계산했더라도 레지스터 쓰기 신호가 꺼져 있으면 그 결과는 아키텍처 상태에 기록되지 않는다. 반대로 잘못된 피연산자 선택 신호가 들어가면 ALU 자체가 정상이어도 엉뚱한 값을 계산하게 된다.

따라서 명령어 실행은 `계산 장치가 값을 만든다`와 `제어 신호가 그 결과를 어느 상태에 반영할지 고른다`를 함께 봐야 한다.

### 제어 방식은 구현에 따라 달라질 수 있다

제어 신호를 조합·순차 논리로 직접 만드는 hardwired control과, 제어 저장소의 microinstruction 순서로 구성하는 microprogrammed control을 대표적으로 비교할 수 있다. 전자는 빠르고 직접적일 수 있지만 복잡한 변경이 어렵고, 후자는 복잡한 동작을 구조화하기 쉬운 대신 추가 조회·순서 제어 비용이 생길 수 있다.

이 선택은 ISA의 명령어 의미를 바꾸는 것이 아니라 그 의미를 구현하는 마이크로아키텍처 선택이다.
