---
kind: concept
contentKey: operating-systems.core.filesystem.buffering
topicContentKey: operating-systems.core.filesystem
slug: buffering
title: "버퍼링(Buffering)"
summary: "사용자 공간·커널·장치 계층이 서로 다른 이유로 I/O를 모으고 지연하며 flush의 의미가 계층마다 달라지는 이유를 설명한다."
level: 1
status: PUBLISHED
displayOrder: 90
references:
  - url: "https://pages.cs.wisc.edu/~remzi/OSTEP/file-implementation.pdf"
    title: "File System Implementation"
    referenceType: BOOK
    language: en
    depth: section
    recommendation: "inode, directory entry, data block, allocation 구조가 file-system access path를 만드는 방식을 확인한다."
    relationNote: "이 Concept에서는 파일 시스템 계층의 배경을 확인하는 보조 자료로 사용하고, 사용자 공간 stream buffering과 커널 page cache는 별도 1차 자료로 확인한다."
    displayOrder: 1
  - url: "https://man7.org/linux/man-pages/man3/setbuf.3.html"
    title: "setbuf(3) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "C 표준 I/O의 unbuffered·line-buffered·block-buffered 모드와 fflush가 사용자 공간 stream buffer를 비우는 의미를 확인한다."
    displayOrder: 2
  - url: "https://docs.kernel.org/admin-guide/mm/concepts.html"
    title: "Concepts overview — Linux kernel documentation"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "파일 읽기와 쓰기가 page cache를 거치는 방식, dirty page와 backing storage 동기화, 메모리 회수의 기본 경계를 확인한다."
    displayOrder: 3
---
# 버퍼링(Buffering)

버퍼링은 생산자와 소비자의 속도나 처리 단위가 다를 때 **데이터를 잠시 모아 두어 I/O 호출 시점과 실제 전송 시점을 분리하는 방식**이다. 하나의 I/O 경로에는 사용자 공간 라이브러리 버퍼, 커널 페이지 캐시, 장치 큐처럼 여러 버퍼가 연속해서 존재할 수 있다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "애플리케이션에서 저장장치까지 이어지는 다계층 버퍼링 경로이다",
  "description": "입출력 데이터는 사용자 공간 버퍼와 커널 페이지 캐시, 블록·장치 계층을 거쳐 최종적으로 저장장치에 도달한다.",
  "params": {
    "layers": [
      {
        "id": "app",
        "title": "애플리케이션",
        "tone": "primary",
        "nodes": [
          {
            "id": "n-app",
            "label": "애플리케이션 코드",
            "detail": "읽기·쓰기 요청 생성"
          }
        ]
      },
      {
        "id": "ubuf",
        "title": "사용자 공간 버퍼",
        "tone": "neutral",
        "nodes": [
          {
            "id": "n-ubuf",
            "label": "라이브러리·런타임 버퍼",
            "detail": "작은 쓰기를 모아 시스템 콜 횟수 감소"
          }
        ]
      },
      {
        "id": "kcache",
        "title": "커널 / 페이지 캐시",
        "tone": "primary",
        "nodes": [
          {
            "id": "n-kcache",
            "label": "페이지 캐시",
            "detail": "커널 메모리에서 파일 블록 캐싱"
          }
        ]
      },
      {
        "id": "blk",
        "title": "블록·장치 계층",
        "tone": "warning",
        "nodes": [
          {
            "id": "n-blk",
            "label": "블록 계층 및 드라이버",
            "detail": "요청 병합·정렬 후 장치에 전달"
          }
        ]
      },
      {
        "id": "disk",
        "title": "저장장치",
        "tone": "success",
        "nodes": [
          {
            "id": "n-disk",
            "label": "SSD / HDD",
            "detail": "영속 저장 매체"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "n-app",
        "to": "n-ubuf",
        "label": "버퍼 기록"
      },
      {
        "from": "n-ubuf",
        "to": "n-kcache",
        "label": "시스템 콜"
      },
      {
        "from": "n-kcache",
        "to": "n-blk",
        "label": "페이지 쓰기·읽기"
      },
      {
        "from": "n-blk",
        "to": "n-disk",
        "label": "장치 입출력"
      }
    ]
  }
}
```

### 사용자 공간 버퍼는 작은 호출을 모을 수 있다

애플리케이션이 아주 작은 쓰기를 반복하면 시스템 콜 수가 많아질 수 있다. 라이브러리 버퍼는 여러 쓰기를 모아 더 큰 단위로 다음 계층에 전달함으로써 호출 비용을 줄일 수 있다.

이때 라이브러리의 `flush()`는 보통 **그 라이브러리가 보유한 버퍼의 데이터를 다음 계층으로 전달하는 것**을 뜻한다. 저장 장치의 영속성까지 완료했다는 의미는 아니다.

### 커널도 별도의 버퍼링을 한다

커널은 쓰기 데이터를 페이지 캐시에 받아 두었다가 나중에 저장 장치로 반영하거나, 읽기에서는 미리 읽기(readahead)로 앞으로 필요할 데이터를 준비할 수 있다. 이런 버퍼링은 처리량을 높일 수 있지만 데이터가 어느 계층까지 이동했는지는 따로 구분해야 한다.

버퍼가 너무 작으면 호출 횟수가 늘고, 너무 크면 메모리 사용량과 데이터가 버퍼 안에 머무는 시간이 길어질 수 있다. 적절한 크기는 접근 패턴과 각 계층의 처리 단위에 따라 달라진다.

버퍼링의 핵심은 **I/O 데이터가 여러 계층의 버퍼를 거칠 수 있으며, 한 계층에서 flush되었다는 사실이 다음 계층의 완료나 영속성까지 자동으로 보장하지 않는다는 점**이다.