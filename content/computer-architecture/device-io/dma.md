---
kind: concept
contentKey: computer-architecture.core.device-io.dma
topicContentKey: computer-architecture.core.device-io
slug: dma
title: "직접 메모리 접근(DMA)"
summary: "CPU가 버퍼와 디스크립터를 준비한 뒤 장치가 메모리와 장치 사이의 대량 데이터 전송을 수행하는 흐름을 설명한다."
level: 2
status: PUBLISHED
displayOrder: 50
references:
  - url: "https://docs.kernel.org/core-api/dma-api-howto.html"
    title: "Dynamic DMA mapping Guide"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "coherent·streaming mapping, DMA ownership과 sync 시점을 확인한다."
    displayOrder: 1
---
# 직접 메모리 접근(DMA)

DMA(Direct Memory Access)는 CPU가 데이터의 각 바이트를 직접 load/store하지 않고, 장치 또는 DMA 엔진이 메모리와 장치 사이의 대량 전송을 수행하도록 하는 메커니즘이다.

CPU는 먼저 전송에 필요한 버퍼 주소, 길이, 방향과 디스크립터를 준비한다. 이후 장치가 전송을 진행하고 완료 또는 오류 상태를 남긴다.

![제어, 데이터 이동, 완료 알림의 세 경로를 구분합니다.](/learning/computer-architecture/dma-path.svg)

*제어, 데이터 이동, 완료 알림의 세 경로를 구분합니다.*

### CPU 개입을 줄이지만 CPU가 완전히 사라지는 것은 아니다

DMA를 사용해도 CPU는 버퍼를 준비하고 장치를 설정하며 완료 결과를 처리해야 한다. 줄어드는 것은 **실제 데이터 블록을 바이트마다 CPU 명령어로 복사하는 부담**이다.

이 덕분에 CPU는 전송이 진행되는 동안 다른 작업을 수행할 수 있고, 큰 데이터를 옮길 때 CPU 사용량을 줄일 수 있다.

### 버퍼에는 소유권 경계가 있다

Linux streaming DMA 매핑을 예로 들면 CPU가 장치에 버퍼를 넘긴 뒤 전송이 끝나고 필요한 동기화가 완료되기 전에 그 버퍼를 재사용하거나 덮어쓰면 장치가 잘못된 데이터를 읽거나 쓸 수 있다. 반대로 장치가 메모리에 쓴 뒤 CPU가 데이터를 사용하기 전에 플랫폼이 요구하는 동기화를 거쳐야 할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "Streaming DMA에서의 버퍼 소유권 경계",
  "description": "CPU가 버퍼를 장치/DMA에 넘긴 시점부터 전송 완료 및 동기화 전까지는 장치 소유 구간이며, 완료 후 CPU가 버퍼를 회수한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      { "id": "cpu1", "label": "CPU 버퍼 소유 및 준비", "badge": "Hand-off 전", "detail": "CPU가 버퍼와 디스크립터를 준비하고 장치에 전송 권한을 넘긴다.", "tone": "primary" },
      { "id": "dma", "label": "Device/DMA 버퍼 소유", "badge": "전송 진행 중", "detail": "장치나 DMA 엔진이 메모리에 직접 읽고 쓰며 CPU의 임의 덮어쓰기를 금지한다.", "tone": "warning" },
      { "id": "cpu2", "label": "CPU 버퍼 회수 및 동기화", "badge": "Completion 이후", "detail": "완료 확인과 플랫폼 동기화를 마친 뒤 CPU가 안전하게 데이터를 사용한다.", "tone": "success" }
    ]
  }
}
```

coherent 매핑에서는 플랫폼이 CPU와 장치 사이의 캐시 가시성을 제공할 수 있지만, 디스크립터 공개 순서나 버퍼의 수명 관리까지 자동으로 보장하는 것은 아니다. 필요한 메모리 배리어와 장치 프로토콜은 별도 계약이다.

DMA 주소 역시 CPU의 애플리케이션 가상 주소와 같은 숫자라고 가정할 수 없다. IOMMU나 버스 매핑을 통해 장치가 사용하는 주소가 따로 정해질 수 있다.

### DMA와 인터럽트는 다른 역할이다

DMA는 **누가 데이터를 옮기는가**를 바꾸고, 인터럽트는 **완료나 이벤트를 CPU에 어떻게 알리는가**와 관련된다. DMA 전송이 끝난 뒤 인터럽트로 완료를 알릴 수도 있고, 소프트웨어가 완료 큐를 폴링할 수도 있다.

따라서 DMA와 인터럽트는 서로 대체하는 하나의 선택지가 아니라 함께 조합될 수 있는 메커니즘이다.
