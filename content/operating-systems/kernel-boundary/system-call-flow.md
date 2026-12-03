---
kind: concept
contentKey: operating-systems.core.kernel-boundary.system-call-flow
topicContentKey: operating-systems.core.kernel-boundary
slug: system-call-flow
title: "시스템 콜 흐름(System Call Flow)"
summary: "사용자 공간의 요청이 통제된 커널 진입을 지나 인자 검증·서비스 실행·결과 반환으로 이어지는 상태 변화를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://man7.org/linux/man-pages/man2/syscall.2.html"
    title: "Linux syscall(2)"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux 시스템 콜 ABI가 아키텍처별로 서로 다른 명령어와 레지스터 규약을 사용하는 점을 확인한다."
    displayOrder: 1
---
# 시스템 콜 흐름(System Call Flow)

시스템 콜은 단순히 `사용자 모드에서 커널 모드로 바뀐다`는 한 단계가 아니다. 사용자 공간에서 요청을 준비하고, 통제된 진입 경로를 지나 커널이 인자를 검증하고 서비스를 실행한 뒤 결과를 다시 사용자 공간에 반환하는 흐름으로 볼 수 있다.

![시스템 콜의 진입·검증·처리·복귀 순서와 오류 반환](/learning/operating-systems/system-call-flow.svg)

### 1. 사용자 공간에서 요청 정보를 준비한다

예를 들어 `read` 계열 요청이라면 파일 디스크립터, 사용자 버퍼 주소, 요청 길이 같은 인자가 필요하다. 런타임이나 라이브러리 래퍼가 이 값을 시스템 콜 ABI에 맞게 준비한다.

### 2. CPU가 정해진 진입 경로로 제어를 넘긴다

애플리케이션은 임의의 커널 함수로 점프해 권한을 얻지 않는다. 아키텍처가 제공하는 통제된 진입 메커니즘을 통해 커널 처리기로 들어가며, 사용자 코드 실행을 다시 이어갈 수 있도록 필요한 상태가 보존된다.

이 과정은 모드 전환을 포함할 수 있지만 그 자체가 문맥 전환을 뜻하지는 않는다.

### 3. 커널이 인자를 검증하고 서비스를 실행한다

커널은 시스템 콜 번호를 기준으로 요청을 분기하고 파일 디스크립터, 접근 권한, 사용자 포인터와 길이 같은 입력을 확인한다.

서비스가 즉시 끝날 수도 있지만 I/O나 자원을 기다려야 한다면 현재 작업을 대기 상태로 두고 스케줄러가 다른 실행 가능한 작업을 실행할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "커널 시스템 콜 서비스 실행 시 즉시 완료와 대기 경로 분기이다",
  "description": "인자 검증 후 커널 서비스가 즉시 완료 가능하면 바로 결과를 반환하고, I/O 등 대기가 필요하면 대기 상태와 사건 발생을 거쳐 재개된다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "exec",
        "label": "커널 서비스 실행",
        "detail": "검증된 인자로 요청된 커널 작업을 수행한다.",
        "tone": "primary",
        "branches": [
          {
            "condition": "즉시 완료 가능",
            "label": "결과 즉시 반환",
            "detail": "대기 없이 사용자 모드로 복귀해 반환값을 전달한다.",
            "tone": "success"
          },
          {
            "condition": "대기 필요",
            "label": "작업 대기(Block) 진입",
            "detail": "CPU를 다른 작업에 양보하고 조건 충족을 기다린다.",
            "tone": "warning"
          }
        ]
      },
      {
        "id": "event",
        "label": "사건 발생 및 실행 가능 전환",
        "detail": "I/O 완료나 자원 해제 시 대기 작업을 깨운다.",
        "tone": "primary"
      },
      {
        "id": "resume",
        "label": "스케줄 후 재개 및 결과 반환",
        "detail": "CPU를 다시 얻어 시스템 콜을 마무리한다.",
        "tone": "success"
      }
    ]
  }
}
```

### 4. 결과를 반환하고 사용자 코드 실행을 재개한다

서비스가 끝나면 커널은 성공 결과, 부분 결과 또는 오류를 ABI에 맞게 전달하고 사용자 모드로 돌아간다. 라이브러리나 런타임은 이를 자신이 제공하는 API 형태로 다시 해석할 수 있다.

시스템 콜 흐름을 이해하는 핵심은 **커널 진입 자체보다 검증·대기·스케줄링·반환이 하나의 자원 요청 생명 주기로 이어진다는 것**이다.
