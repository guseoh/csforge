---
kind: concept
contentKey: computer-architecture.core.device-io.device-cpu-memory-path
topicContentKey: computer-architecture.core.device-io
slug: device-cpu-memory-path
title: "장치·CPU·메모리 입출력 경로(Device, CPU and Memory Path)"
summary: "디스크립터 준비부터 DMA·완료·인터럽트 또는 폴링·소프트웨어 소비까지 장치 입출력의 전체 데이터 경로를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 60
references:
  - url: "https://docs.kernel.org/core-api/dma-api-howto.html"
    title: "Dynamic DMA mapping Guide"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "coherent·streaming mapping, DMA ownership과 sync 시점을 확인한다."
    displayOrder: 1
---
# 장치·CPU·메모리 입출력 경로(Device, CPU and Memory Path)

지금까지 본 Programmed I/O, MMIO, DMA와 인터럽트는 실제 입출력 경로에서 서로 연결되어 사용될 수 있다. 장치에서 애플리케이션이 사용할 수 있는 데이터까지 도달하는 과정을 하나의 흐름으로 보면 각 메커니즘의 역할을 구분하기 쉽다.

수신 경로를 단순화하면 CPU/드라이버가 먼저 디스크립터와 버퍼를 준비하고 장치가 데이터를 받은 뒤 DMA로 메모리에 기록할 수 있다. 전송이 끝나면 완료 상태를 남기고 인터럽트 또는 폴링으로 소프트웨어가 이를 확인한다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "장치·CPU·메모리 수신 입출력의 전체 경로",
  "description": "CPU/드라이버가 디스크립터와 버퍼를 준비하면 장치가 DMA로 메모리에 기록하고, 완료 상태와 알림을 거쳐 소프트웨어가 데이터를 소비한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "prep", "label": "CPU/드라이버 버퍼 준비", "badge": "Descriptor + Buffer", "detail": "전송에 사용할 메모리 버퍼와 디스크립터를 준비해 장치에 전달한다.", "tone": "primary" },
      { "id": "dev", "label": "장치 수신 및 DMA 전송", "badge": "Device → Memory", "detail": "장치가 외부 데이터를 수신해 DMA로 메인 메모리에 직접 기록한다.", "tone": "warning" },
      { "id": "comp", "label": "완료 상태 기록", "badge": "Completion State", "detail": "전송 길이와 오류 여부를 완료 엔트리에 남긴다.", "tone": "neutral" },
      { "id": "notify", "label": "인터럽트 또는 폴링 확인", "badge": "완료 알림", "detail": "인터럽트 수신이나 완료 큐 폴링으로 전송 완료를 감지한다.", "tone": "primary" },
      { "id": "consume", "label": "소프트웨어 데이터 소비", "detail": "완료 상태 확인과 동기화를 마친 뒤 상위 소프트웨어가 데이터를 처리한다.", "tone": "success" }
    ]
  }
}
```

### 각 단계의 완료 시점은 서로 다르다

다음 사건은 같은 시점이 아니다.

- 장치가 외부 데이터를 받았다.
- DMA가 메모리 쓰기를 끝냈다.
- 완료 엔트리가 준비됐다.
- 인터럽트가 CPU에 전달됐다.
- 핸들러 또는 폴링 코드가 완료를 확인했다.
- 상위 소프트웨어가 데이터를 사용하기 시작했다.

이 구분이 중요한 이유는 어느 단계에서 기다리고 있는지에 따라 지연 시간의 원인과 다음 동작이 달라지기 때문이다.

### 버퍼 소유권도 단계에 따라 이동한다

CPU가 디스크립터를 제출해 장치에 버퍼를 넘긴 동안에는 소프트웨어가 그 버퍼를 임의로 재사용하면 안 된다. DMA 완료 이후 필요한 동기화를 마친 뒤 다시 CPU가 버퍼를 소유하고 처리할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "DMA 입출력 과정의 버퍼 소유권 이동",
  "description": "CPU가 준비한 버퍼를 장치에 넘겨준 동안에는 장치가 독점 접근하고, 전송 완료 후 CPU가 소유권을 회수해 처리한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "cpu_prep", "label": "CPU 버퍼 준비", "badge": "CPU 소유", "detail": "디스크립터와 버퍼를 구성한 뒤 장치에 소유권을 넘긴다(hand-off).", "tone": "primary" },
      { "id": "dev_xfer", "label": "장치 DMA 전송 수행", "badge": "Device 소유", "detail": "장치가 전송하는 동안 소프트웨어는 버퍼를 임의로 재사용하지 않는다.", "tone": "warning" },
      { "id": "cpu_reclaim", "label": "CPU 버퍼 회수 및 처리", "badge": "완료 후 회수", "detail": "DMA 완료와 필요한 동기화를 마친 뒤 CPU가 다시 버퍼를 소유한다.", "tone": "success" }
    ]
  }
}
```

### 완료 알림과 데이터 이동을 분리한다

DMA는 데이터 전송을 담당하고, 인터럽트나 폴링은 완료를 알아차리는 방법이다. 인터럽트 핸들러에 들어왔다는 사실만으로 애플리케이션 수준 입출력이 모두 끝난 것도 아니다. 소프트웨어는 완료 상태와 바이트 수·오류를 확인하고 다음 처리 단계로 넘겨야 한다.

이 Topic의 핵심은 입출력을 `CPU가 장치에서 값을 한 번 읽는다`는 단일 동작으로 보지 않는 것이다. **제어 레지스터 접근, 데이터 전송, 완료 알림과 소프트웨어 소비가 서로 다른 단계로 이어진다.**
