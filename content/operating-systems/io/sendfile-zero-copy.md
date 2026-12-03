---
kind: concept
contentKey: operating-systems.core.io.sendfile-zero-copy
topicContentKey: operating-systems.core.io
slug: sendfile-zero-copy
title: "sendfile과 제로 카피(Zero-Copy)"
summary: "커널 내부 데이터 복사를 줄여 파일에서 소켓으로 전송하는 경로를 최적화하는 조건을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 90
references:
  - url: "https://man7.org/linux/man-pages/man2/sendfile.2.html"
    title: "sendfile(2) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "file-to-output kernel transfer와 partial result/O_NONBLOCK 경계를 확인한다."
    displayOrder: 1
---
# sendfile과 제로 카피(Zero-Copy)

일반적인 파일-소켓 전송 경로를 단순화하면 애플리케이션이 파일 데이터를 사용자 공간 버퍼로 읽고, 다시 소켓에 써서 커널로 전달한다. 애플리케이션이 바이트 내용을 직접 검사하거나 변환하지 않는다면 이 과정의 일부 복사와 시스템 콜은 불필요한 비용이 될 수 있다.

`sendfile()`은 입력 파일 디스크립터의 데이터를 출력 디스크립터 쪽으로 보내는 작업을 커널에 맡겨 **애플리케이션의 사용자 공간 버퍼를 거치는 데이터 복사를 줄일 수 있는 인터페이스**다.

### 제로 카피는 복사가 물리적으로 0번이라는 뜻이 아니다

제로 카피(zero-copy)는 보통 특정 데이터 경로에서 CPU가 수행하는 불필요한 메모리 복사를 줄인다는 의미다. 저장 장치에서 메모리로 데이터가 이동하거나 NIC가 DMA로 전송하는 것까지 모든 환경에서 복사가 전혀 없다는 뜻은 아니다. 실제 데이터 경로는 커널, 파일 시스템, 장치, 프로토콜 기능에 따라 달라질 수 있다.

따라서 이름 자체보다 **어떤 복사와 CPU 메모리 트래픽을 줄였는지**를 봐야 한다.

### 일부 전송(partial transfer)은 그대로 존재한다

`sendfile()`도 요청한 전체 바이트를 한 번에 전송한다고 보장하지 않는다. 출력 쪽이 지금 받아들일 수 있는 양보다 요청이 크면 일부만 전송될 수 있고, 논블로킹 파일 디스크립터에서는 나중에 다시 시도해야 할 수도 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "sendfile()에서 일부 전송(partial transfer)을 이어가는 반복 흐름이다",
  "description": "전체 길이 N 중 한 번의 sendfile() 호출이 n바이트만 전송할 수 있으므로 오프셋을 갱신하고 남은 길이가 양수이면 전송을 계속해야 한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "total",
        "label": "전체 전송 길이 N 설정",
        "detail": "파일에서 소켓으로 보낼 총 바이트 수를 정한다.",
        "tone": "neutral"
      },
      {
        "id": "call",
        "label": "sendfile() 호출로 n바이트 전송",
        "detail": "커널 버퍼 상황에 따라 요청보다 적은 일부만 전송될 수 있다.",
        "tone": "primary"
      },
      {
        "id": "offset",
        "label": "offset += n 갱신",
        "detail": "이미 전송된 바이트 수만큼 시작 오프셋과 남은 길이를 조정한다.",
        "tone": "warning"
      },
      {
        "id": "loop",
        "label": "남은 길이가 양수이면 이어서 전송",
        "detail": "전체 N바이트가 완료될 때까지 sendfile()을 반복한다.",
        "tone": "success"
      }
    ]
  }
}
```

즉 데이터 경로 최적화가 스트림의 부분 쓰기나 백프레셔 문제까지 없애 주는 것은 아니다.

### 전송 중인 원본 파일의 수명과 수정 경계를 지킨다

Linux `sendfile(2)`는 출력이 제로 카피를 지원하는 소켓이나 파이프일 때, **상대편이 전송 데이터를 소비할 때까지 해당 원본 파일 부분을 수정하지 말라**고 명시한다. 예를 들어 파일을 `sendfile()`로 전달한 직후 같은 inode의 내용을 제자리 덮어쓰면 상대가 아직 읽고 있는 페이지의 데이터가 바뀔 수 있다. 완성한 새 파일을 별도로 만들고 이름을 원자적으로 교체하는 게시 방식은 기존 전송과 새 내용을 분리하는 데 도움이 된다. 단, 다른 API·파일 시스템의 보장과 교체 정책을 확인해야 한다.

### 애플리케이션이 내용을 처리해야 한다면 다른 경로가 필요할 수 있다

전송 중 압축, 변환, 동적 직렬화처럼 애플리케이션이 실제 바이트를 다뤄야 한다면 사용자 공간 처리가 필요할 수 있다. 반대로 이미 완성된 파일을 그대로 출력으로 전달하는 경우에는 커널이 보조하는 전송 경로가 잘 맞을 수 있다.

`mmap()`과도 목적이 다르다. `mmap()`은 파일을 프로세스 주소 공간에 연결해 애플리케이션이 메모리처럼 접근하게 하고, `sendfile()`은 애플리케이션이 내용을 직접 읽지 않은 채 파일에서 출력 대상으로 보내는 전송을 커널에 맡긴다. 핵심은 **애플리케이션이 데이터를 직접 소비·변환할 것인지, 아니면 그대로 전달할 것인지에 따라 데이터 경로를 선택하는 것**이다.
