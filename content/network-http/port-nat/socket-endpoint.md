---
kind: concept
contentKey: network-http.core.port-nat.socket-endpoint
topicContentKey: network-http.core.port-nat
slug: socket-endpoint
title: "소켓 종단점"
summary: "IP 주소·포트·전송 프로토콜 조합으로 통신의 한쪽 종단점을 표현하고 수신 대기 소켓과 연결 소켓을 구분한다."
level: 1
status: PUBLISHED
displayOrder: 20
references:
  - url: "https://www.rfc-editor.org/rfc/rfc6335"
    title: "Service Name and Transport Protocol Port Number Registry"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "전송 프로토콜의 서비스 이름과 포트 번호 공간을 확인한다."
    displayOrder: 1
---
# 소켓 종단점

인터넷 통신의 한쪽 끝은 전송 프로토콜과 IP 주소, 포트의 조합으로 표현할 수 있습니다. 소켓은 애플리케이션이 운영체제의 통신 기능을 사용하기 위한 객체 또는 핸들이며 주소 자체와 동일하지 않습니다.

### 수신 대기와 성립된 연결

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "단일 리스닝 소켓과 다중 성립 연결 구분",
  "description": "서버는 하나의 리스닝 포트(0.0.0.0:443/TCP)로 대기하면서 서로 다른 클라이언트 종단점과의 4-튜플 연결을 독립적으로 유지합니다.",
  "params": {
    "layers": [
      {
        "id": "listen-layer",
        "title": "서버 리스닝 소켓",
        "tone": "primary",
        "nodes": [
          {
            "id": "listener",
            "label": "0.0.0.0:443 / TCP",
            "badge": "LISTENING",
            "detail": "신규 TCP 연결 수락을 대기하는 리스닝 종단점",
            "tone": "primary"
          }
        ]
      },
      {
        "id": "conn-layer",
        "title": "성립된 개별 TCP 연결",
        "subtitle": "로컬 198.51.100.20:443과 각 원격 주소·포트 조합으로 식별",
        "tone": "success",
        "nodes": [
          {
            "id": "conn1",
            "label": "연결 1",
            "badge": "ESTABLISHED",
            "detail": "198.51.100.20:443 ↔ 192.0.2.10:53124",
            "tone": "success"
          },
          {
            "id": "conn2",
            "label": "연결 2",
            "badge": "ESTABLISHED",
            "detail": "198.51.100.20:443 ↔ 192.0.2.11:60431",
            "tone": "success"
          }
        ]
      }
    ],
    "flows": [
      { "from": "listener", "to": "conn1", "label": "accept", "tone": "success" },
      { "from": "listener", "to": "conn2", "label": "accept", "tone": "success" }
    ]
  }
}
```

리스닝 소켓은 새 연결을 기다립니다. 연결이 성립하면 accept 등을 통해 별도의 연결 소켓을 사용할 수 있습니다. 각 연결은 로컬과 원격 종단점의 상태를 가집니다. UDP 소켓도 주소·포트에 바인딩할 수 있지만 TCP의 핸드셰이크와 신뢰성 상태를 제공하지 않습니다.

### 바인딩과 접근 가능성

IPv4 0.0.0.0에 바인딩하면 일반적으로 여러 로컬 IPv4 주소로 향하는 요청을 받을 수 있습니다. 특정 주소로 제한하면 다른 목적지 주소의 연결이 그 소켓과 매칭되지 않을 수 있습니다. 물리 인터페이스 제한과는 구분해야 합니다.

와일드카드 바인딩만으로 인터넷에서 접근 가능한 것은 아닙니다. 경로, 방화벽 및 기타 네트워크 정책이 별도로 적용됩니다.
