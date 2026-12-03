---
kind: concept
contentKey: computer-architecture.core.pipeline-ilp.pipeline-stages
topicContentKey: computer-architecture.core.pipeline-ilp
slug: pipeline-stages
title: "파이프라인 단계(Pipeline Stages)"
summary: "명령어 실행을 여러 단계로 나누어 겹쳐 처리할 때 처리량과 지연 시간이 어떻게 달라지는지 설명한다."
level: 1
status: PUBLISHED
displayOrder: 10
references:
  - url: "https://courses.cs.cornell.edu/cs3410/2026sp/notes/pipelining.html"
    title: "Cornell CS 3410 Spring 2026: Pipelining and Performance"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "명령어 수·CPI·클록 주기와 파이프라인 처리량을 비교한다."
    displayOrder: 1
    relationNote: "Pipelined Processors의 단계 중첩과 pipeline register, 이상적인 CPI를 확인한다."
---
# 파이프라인 단계(Pipeline Stages)

CPU가 명령어 하나를 완전히 끝낸 뒤 다음 명령어를 시작한다면, 한 명령어가 ALU를 사용하는 동안 인출 회로처럼 다른 부분은 놀 수 있다. 파이프라인은 명령어 실행 경로를 여러 단계(stage)로 나누고 **서로 다른 명령어가 서로 다른 단계를 동시에 사용하도록 겹쳐 실행**한다.

고전적인 RISC 설명에서는 다음 다섯 단계를 자주 사용한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "고전적 RISC 5단계 파이프라인 (IF → ID → EX → MEM → WB)",
  "description": "명령어 실행을 인출·해독·실행·메모리·쓰기 되돌리기의 5단계로 나누어 서로 다른 명령어가 각 단계를 동시에 점유하게 만든다.",
  "params": {
    "direction": "horizontal",
    "steps": [
      { "id": "if", "label": "IF (Fetch)", "detail": "PC가 가리키는 명령어를 메모리에서 인출한다.", "tone": "primary" },
      { "id": "id", "label": "ID (Decode)", "detail": "명령어를 해독하고 소스 레지스터를 읽는다.", "tone": "primary" },
      { "id": "ex", "label": "EX (Execute)", "detail": "ALU 연산이나 메모리 유효 주소를 계산한다.", "tone": "warning" },
      { "id": "mem", "label": "MEM (Memory)", "detail": "필요 시 데이터 메모리를 읽거나 쓴다.", "tone": "warning" },
      { "id": "wb", "label": "WB (Write-Back)", "detail": "최종 결과를 목적지 레지스터에 기록한다.", "tone": "success" }
    ]
  }
}
```

이 다섯 단계는 이해를 위한 대표 모델이다. 실제 CPU가 반드시 같은 단계 수와 경계를 사용한다는 뜻은 아니다.

### 여러 명령어가 겹쳐 진행된다

![같은 열의 명령어는 동시에 서로 다른 단계를 사용합니다.](/learning/computer-architecture/pipeline-stages.svg)

*같은 열의 명령어는 동시에 서로 다른 단계를 사용합니다.*

I1이 EX 단계에 있을 때 I2는 ID, I3는 IF 단계에 있을 수 있다. 따라서 첫 명령어의 결과가 나오는 시간 자체가 크게 줄어드는 것이 아니라, 파이프라인이 채워진 뒤 **명령어가 완료되는 간격**을 줄여 처리량을 높이는 것이 핵심이다.

### 지연 시간과 처리량을 구분한다

5-stage 파이프라인에서 명령어 하나는 여전히 여러 단계를 모두 지나야 한다. 그래서 `파이프라인을 쓰면 명령어 하나가 5배 빨라진다`고 이해하면 안 된다.

이상적인 경우 파이프라인이 채워진 뒤 매 주기마다 명령어 하나가 완료될 수 있지만, 실제로는 의존성, 하드웨어 자원 충돌, 분기, 캐시 미스 때문에 빈 주기가 생길 수 있다.

### 단계를 더 많이 나누는 것도 비용이 있다

긴 조합 논리를 더 짧은 단계로 나누면 클록 주기를 줄일 수 있다. 하지만 단계 사이의 파이프라인 레지스터에도 비용이 있고, 단계 간 작업량이 고르지 않으면 가장 느린 단계가 여전히 클록을 제한한다.

또한 여러 명령어가 동시에 진행되면 앞 명령어의 결과를 뒤 명령어가 필요하거나 다음 PC가 아직 정해지지 않은 문제가 생긴다. 이런 제약을 **파이프라인 해저드**라고 하며 다음 Concept에서 구분한다.
