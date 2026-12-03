---
kind: concept
contentKey: operating-systems.core.process.pcb
topicContentKey: operating-systems.core.process
slug: pcb
title: "프로세스 제어 블록(PCB)"
summary: "커널이 프로세스 식별 정보·실행 상태·스케줄링·자원 관계를 추적하는 메타데이터의 역할을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://docs.kernel.org/scheduler/sched-arch.html"
    title: "CPU Scheduler implementation hints for architecture specific code"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux의 architecture-specific switch_to()와 runqueue lock 처리를 context-switch 구현 사례로 확인한다."
    displayOrder: 1
---
# 프로세스 제어 블록(PCB)

운영체제가 프로세스를 CPU에서 잠시 멈췄다가 나중에 다시 실행하려면 실행 위치뿐 아니라 프로세스의 식별 정보, 스케줄링 상태와 자원 관계도 기억해야 한다. 교과서에서는 이런 **커널 측 메타데이터의 개념적 묶음**을 PCB(Process Control Block)라고 부른다.

PCB는 특정 운영체제의 실제 구조체 이름과 반드시 일치하는 개념은 아니다. 구현에서는 상태가 여러 커널 구조에 나뉠 수 있지만, 프로세스 생명주기를 관리하기 위해 필요한 정보의 종류는 비슷하다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "프로세스 제어 블록(PCB)이 보관하는 핵심 메타데이터 구성이다",
  "description": "커널은 각 프로세스의 식별·실행·스케줄링·주소 공간·열린 자원 정보를 PCB에 모아 프로세스 생명주기를 관리한다.",
  "params": {
    "layers": [
      {
        "id": "root",
        "title": "프로세스 메타데이터(PCB)",
        "tone": "primary",
        "nodes": [
          {
            "id": "pcb",
            "label": "PCB",
            "detail": "커널이 프로세스별로 유지하는 핵심 제어 구조체",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "fields",
        "title": "세부 관리 영역",
        "tone": "neutral",
        "nodes": [
          {
            "id": "id",
            "label": "식별·자격 정보",
            "detail": "PID, PPID, UID/GID 등"
          },
          {
            "id": "exec",
            "label": "실행 상태",
            "detail": "레지스터 문맥, 프로그램 카운터, 상태"
          },
          {
            "id": "sched",
            "label": "스케줄링 정보",
            "detail": "우선순위, 누적 CPU 시간, 대기 큐 정보"
          },
          {
            "id": "addr",
            "label": "주소 공간 관계",
            "detail": "페이지 테이블, 메모리 매핑 정보"
          },
          {
            "id": "res",
            "label": "열린 자원·시그널",
            "detail": "FD 테이블, 시그널 마스크와 핸들러"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "pcb",
        "to": "id"
      },
      {
        "from": "pcb",
        "to": "exec"
      },
      {
        "from": "pcb",
        "to": "sched"
      },
      {
        "from": "pcb",
        "to": "addr"
      },
      {
        "from": "pcb",
        "to": "res"
      }
    ]
  }
}
```

### 문맥 전환에서는 재개 가능한 상태가 필요하다

스케줄러가 프로세스 A 대신 B를 실행하려면 A의 필요한 CPU 실행 문맥을 보존하고 B의 문맥을 복원해야 한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "문맥 전환 시 PCB를 이용한 문맥 저장과 복원 흐름이다",
  "description": "프로세스 A를 중단하고 B로 전환할 때 A의 재개 상태를 저장한 뒤 스케줄러가 선택한 B의 문맥을 복원하여 실행을 이어간다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "run-a",
        "label": "프로세스 A 실행 중",
        "detail": "CPU가 A의 명령어와 레지스터 상태로 동작한다.",
        "tone": "primary"
      },
      {
        "id": "save-a",
        "label": "A 문맥 저장",
        "badge": "PCB 기록",
        "detail": "A를 나중에 재개할 수 있도록 레지스터와 PC를 저장한다.",
        "tone": "warning"
      },
      {
        "id": "pick-b",
        "label": "스케줄러가 B 선택",
        "detail": "실행 가능한 다음 작업으로 프로세스 B를 결정한다.",
        "tone": "neutral"
      },
      {
        "id": "load-b",
        "label": "B 문맥 복원",
        "badge": "PCB 복원",
        "detail": "B의 저장된 문맥을 CPU에 적재한다.",
        "tone": "warning"
      },
      {
        "id": "run-b",
        "label": "프로세스 B 실행 중",
        "detail": "CPU가 B의 중단 지점부터 실행을 재개한다.",
        "tone": "success"
      }
    ]
  }
}
```

정확히 어떤 레지스터가 어디에 저장되는지는 아키텍처와 운영체제 구현에 따라 다를 수 있다. PCB를 `모든 레지스터가 들어 있는 하나의 구조체`로 외우기보다 **프로세스를 중단하고 다시 이어가기 위해 커널이 필요한 상태를 지속적으로 추적한다**고 이해하는 편이 정확하다.

### PCB 성격의 상태는 스케줄링 외 생명주기에도 쓰인다

프로세스가 준비 상태인지 대기 상태인지, 부모가 누구인지, 종료 상태값이 남아 있는지 같은 정보도 프로세스 생명주기 관리에 필요하다.

프로세스가 종료되어 주소 공간과 대부분의 실행 자원이 회수된 뒤에도 부모가 종료 상태를 수집할 때까지 최소한의 메타데이터가 남을 수 있다. 이 상태는 뒤의 자식 프로세스 대기와 회수(Wait and Reap) Concept과 연결된다.
