---
kind: concept
contentKey: operating-systems.core.process.process-create
topicContentKey: operating-systems.core.process
slug: process-create
title: "프로세스 생성(Process Creation)"
summary: "새 프로세스를 만들 때 실행 식별 정보·주소 공간·자원 관계가 어떻게 초기화되는지 설명한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://man7.org/linux/man-pages/man2/fork.2.html"
    title: "fork(2) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "Linux fork가 분리된 address space를 copy-on-write page로 구현하는 경계를 확인한다."
    displayOrder: 1
---
# 프로세스 생성(Process Creation)

새 프로세스를 만든다는 것은 코드 파일을 한 번 더 복사하는 일이 아니다. 운영체제는 새로운 프로세스 식별 정보와 스케줄링 대상, 주소 공간 관계, 자원 참조를 만들고 부모와 자식 사이에 무엇을 복제하거나 연결할지 정한다.

Unix 계열 모델에서는 `fork`와 `exec`를 구분하면 생성 흐름을 이해하기 쉽다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "fork()와 exec()로 이어지는 프로세스 생성과 프로그램 교체 흐름이다",
  "description": "부모 프로세스가 fork()로 자식을 복제한 뒤, 자식이 exec()를 호출해 새 프로그램 이미지로 교체하여 실행하는 전형적인 유닉스 모델이다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "parent",
        "label": "부모 프로세스 fork() 호출",
        "detail": "현재 실행 중인 부모가 자식 프로세스 생성을 요청한다.",
        "tone": "primary",
        "branches": [
          {
            "condition": "부모 경로",
            "label": "부모 프로세스 계속 실행",
            "detail": "자식 PID를 반환받아 자신의 작업을 이어간다.",
            "tone": "neutral"
          },
          {
            "condition": "자식 경로",
            "label": "자식 프로세스 생성",
            "detail": "부모와 유사한 초기 상태로 분기해 실행을 시작한다.",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "exec",
        "label": "자식이 exec() 호출",
        "detail": "자식 프로세스의 주소 공간을 새 실행 파일로 교체한다.",
        "tone": "warning"
      },
      {
        "id": "image",
        "label": "새 프로그램 이미지 실행",
        "detail": "동일한 자식 PID를 유지한 채 새 프로그램의 진입점부터 실행한다.",
        "tone": "success"
      }
    ]
  }
}
```

`fork`는 자식 프로세스를 생성하고, `execve`는 성공하면 현재 프로세스의 프로그램 이미지(program image)를 다른 프로그램으로 교체한다.

### 주소 공간은 논리적으로 분리된다

`fork` 직후 부모와 자식의 메모리 내용은 비슷하게 시작할 수 있지만 각각 별도의 프로세스 주소 공간을 가진다. 한쪽의 일반적인 전용 메모리 변경이 다른 쪽에 그대로 반영되는 구조는 아니다.

실제 구현은 모든 물리 페이지를 즉시 복사하지 않고 쓰기 시 복사(copy-on-write)를 사용할 수 있다. 처음에는 페이지를 공유하다가 쓰기가 발생하면 필요한 페이지를 분리하는 방식이다.

즉 **논리적인 주소 공간 독립성과 물리 페이지의 일시적 공유를 구분**해야 한다.

### 자원마다 상속 방식이 다르다

`fork` 뒤 파일 디스크립터 엔트리가 자식에도 만들어질 수 있지만 같은 기반 열린 파일 상태(open file description)를 참조할 수 있다. 그래서 `모든 자원이 완전히 복사된다`고 일반화하면 안 된다.

새 프로세스 생성은 결국 **실행 문맥, 메모리, 커널 자원이 각 자원의 규칙에 따라 복제·공유·초기화되는 생명주기 사건**이다.
