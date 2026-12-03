---
kind: concept
contentKey: operating-systems.core.io.non-blocking-io
topicContentKey: operating-systems.core.io
slug: non-blocking-io
title: "논블로킹 입출력(Non-Blocking I/O)"
summary: "지금 가능한 만큼만 진행하고 즉시 반환할 때 호출자가 부분 진행 상태와 재시도 시점을 관리해야 하는 이유를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 30
references:
  - url: "https://man7.org/linux/man-pages/man2/read.2.html"
    title: "read(2) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "read()의 partial result와 O_NONBLOCK/EAGAIN 계약을 확인한다."
    displayOrder: 1
  - url: "https://techblog.woowahan.com/2667/"
    title: "배달의민족 최전방 시스템! ‘가게노출 시스템’을 소개합니다."
    referenceType: COMPANY_TECH_BLOG
    language: ko
    depth: article
    recommendation: "실제 WebFlux 기반 서비스에서 non-blocking/event-driven I/O를 선택한 배경과 thread resource trade-off를 사례로 확인한다."
    displayOrder: 2
---
# 논블로킹 입출력(Non-Blocking I/O)

논블로킹 I/O는 I/O 연산을 지금 진행할 수 없을 때 호출한 실행 흐름을 재우지 않고 **즉시 제어권을 돌려주는 방식**이다. Linux에서 `O_NONBLOCK`이 유효하게 적용되는 **소켓·파이프 등의 파일 디스크립터**는 읽기를 당장 진행할 수 없으면 `EAGAIN` 또는 `EWOULDBLOCK`으로 반환할 수 있다. 단, 스트림 소켓의 수신 버퍼가 비어도 상대가 송신 방향을 종료했다면 결과가 EOF(0)일 수 있으므로 단순히 '데이터 없음 = EAGAIN'으로 판단하면 안 된다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "논블로킹 스트림 소켓 read() 반환값 분기 처리이다",
  "description": "양수 길이를 요청한 논블로킹 read()의 반환값이 양수, 0, -1일 때 각각 파서 진행·EOF 처리·errno 확인으로 분기하는 구조이다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "read",
        "label": "read(fd, buf, 양수 길이) 호출",
        "detail": "논블로킹 스트림 소켓에서 즉시 가능한 만큼 읽는다.",
        "tone": "primary",
        "branches": [
          {
            "condition": "반환값 양수",
            "label": "읽은 바이트만큼 파서 진행",
            "detail": "수신된 데이터로 프로토콜 파싱을 이어간다.",
            "tone": "success"
          },
          {
            "condition": "반환값 0",
            "label": "상대 송신 종료(EOF)",
            "detail": "남은 데이터를 모두 소진했으므로 연결 종료를 처리한다.",
            "tone": "neutral"
          },
          {
            "condition": "반환값 -1",
            "label": "errno 상세 확인",
            "detail": "오류 원인을 구분해 대기·재시도·실패를 결정한다.",
            "tone": "warning"
          }
        ]
      },
      {
        "id": "errno",
        "label": "반환값 -1일 때 errno 분기",
        "detail": "재시도 가능한 일시 상태와 실제 오류를 구분한다.",
        "tone": "warning",
        "branches": [
          {
            "condition": "EAGAIN/EWOULDBLOCK",
            "label": "준비 알림 대기",
            "detail": "지금 읽을 데이터가 없으므로 이벤트 루프로 복귀한다.",
            "tone": "primary"
          },
          {
            "condition": "EINTR",
            "label": "정책에 따라 재시도",
            "detail": "시그널로 중단된 경우 읽기 호출을 다시 시도한다.",
            "tone": "warning"
          },
          {
            "condition": "기타 오류",
            "label": "실패 처리",
            "detail": "연결 오류 등 복구 불가 상태를 처리한다.",
            "tone": "danger"
          }
        ]
      }
    ]
  }
}
```

### 호출자가 부분 진행 상태를 관리한다

현재 2KiB만 읽을 수 있다면 10KiB 메시지를 기다리고 있더라도 `read()`는 2KiB만 반환할 수 있다. `write()`도 출력 버퍼가 받아들일 수 있는 일부 바이트만 진행할 수 있다.

따라서 호출자는 버퍼 위치와 남은 데이터, 프로토콜 파싱 상태를 보존하고 다음 호출에서 이어서 처리해야 한다.

### 파일 종류에 따라 O_NONBLOCK의 효과가 다르다

Linux `open(2)`에 따르면 일반 파일(regular file)과 블록 장치는 `O_NONBLOCK` 플래그가 설정되어도 장치 작업이 필요할 때 I/O가 잠시 블로킹될 수 있다. 따라서 **논블로킹 소켓의 readiness 모델을 모든 파일 I/O에 그대로 적용하면 안 된다.** 이벤트 루프에서 디스크 파일을 처리할 때는 작업 스레드 분리나 비동기 완료 API를 고려해야 하며, 완료 기반 비동기 I/O와 `O_NONBLOCK`은 별도 계약이다.

### 바쁜 폴링과는 다르다

논블로킹이라는 이유로 준비되지 않은 fd에 `read()`를 계속 반복하면 CPU를 낭비한다. 보통 준비 알림(readiness notification)과 결합해 **언제 다시 시도할 가치가 있는지**를 기다린다.

논블로킹 I/O는 연산을 제출한 뒤 커널이 나중에 완료 결과를 돌려주는 비동기 완료 모델과도 다르다. 핵심은 **지금 가능한 만큼만 수행하고, 불가능하면 기다리지 않은 채 반환하며 재시도 책임을 호출자가 가진다는 점**이다.