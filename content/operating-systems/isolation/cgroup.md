---
kind: concept
contentKey: operating-systems.core.isolation.cgroup
topicContentKey: operating-systems.core.isolation
slug: cgroup
title: "cgroup"
summary: "프로세스 집합의 CPU·메모리 등 자원 사용량을 측정하고 제한하는 경계를 설명한다."
level: 2
status: PUBLISHED
displayOrder: 40
references:
  - url: "https://man7.org/linux/man-pages/man7/cgroups.7.html"
    title: "cgroups(7) — Linux manual page"
    referenceType: OFFICIAL
    language: en
    depth: section
    recommendation: "프로세스 자원 제한과 컨테이너 경계를 확인한다."
    displayOrder: 1
  - url: "https://d2.naver.com/helloworld/7248350"
    title: "리눅스의 Control Groups 기능이 Kubernetes에 어떻게 적용되는지 살펴보기"
    referenceType: COMPANY_TECH_BLOG
    language: ko
    depth: article
    recommendation: "Kubernetes 자원 설정이 실제 Linux cgroup 메모리 설정으로 연결되는 과정을 운영 사례로 확인한다."
    relationNote: "이 글의 실습은 cgroups v1의 memory.limit_in_bytes·memory.soft_limit_in_bytes와 Kubernetes request/limit 연결 사례다. Concept의 cgroups v2 memory.max·memory.oom.group의 동작은 이 v1 예제로 확인할 수 없으며 별도 커널 문서를 기준으로 판단한다."
    displayOrder: 2
---
# cgroup

Linux cgroup은 프로세스들을 그룹으로 묶어 CPU, 메모리, I/O 같은 자원 사용량을 **측정하고 제한하거나 상대적인 비중을 조정하는 메커니즘**이다. 네임스페이스가 프로세스마다 보이는 자원 관점을 분리한다면, cgroup은 프로세스 집합이 자원을 얼마나 사용할 수 있는지를 다룬다.

### 그룹 단위로 자원 정책을 적용한다

프로세스가 어느 cgroup에 속하는지에 따라 각 컨트롤러가 사용량을 집계하고 상한, 할당량(quota), 상대 비중(weight) 같은 정책을 적용할 수 있다. CPU 컨트롤러는 실행 시간을 제한하거나 상대적인 CPU 비중을 조정할 수 있고, 메모리 컨트롤러는 그룹의 메모리 사용량과 압박 상태를 추적하며 상한을 적용할 수 있다.

구체적인 동작은 컨트롤러와 커널 설정에 따라 다르므로 모든 자원이 동일한 방식으로 제한된다고 가정하면 안 된다.

### 상한에 도달했을 때의 결과도 자원마다 다르다

CPU 할당량에 도달하면 실행 가능한 태스크가 있어도 일정 기간 CPU 사용이 제한(throttling)될 수 있다. 메모리 압박에서는 메모리 회수(reclaim)가 일어나고, `memory.max` 같은 상한을 더 이상 만족할 수 없으면 해당 memory cgroup 안에서 OOM 처리가 일어날 수 있다.

하지만 **그 cgroup에 속한 모든 프로세스를 하나의 단위로 함께 종료하는 것은 `memory.max` 자체의 기본 보장이 아니다.** 그룹 단위 OOM 처리 여부는 `memory.oom.group` 같은 별도 정책과 구분해야 한다.

따라서 `cgroup 상한 초과 = 항상 즉시 프로세스 종료` 또는 `항상 그룹 전체 종료`처럼 단순화하면 안 된다.

### 네임스페이스와 역할이 다르다

네임스페이스는 PID, 마운트, 네트워크처럼 프로세스가 보는 자원의 이름 공간을 분리하고, cgroup은 CPU·메모리·I/O 사용량을 측정하고 제한한다. 컨테이너 환경에서는 두 메커니즘이 함께 사용될 수 있지만 **보이는 범위의 격리와 자원 제어는 서로 다른 책임**이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "architecture",
  "title": "cgroup이 프로세스 그룹에 CPU·메모리·I/O 자원 정책을 적용하는 구조이다",
  "description": "여러 프로세스가 하나의 cgroup에 속하면 CPU·메모리·I/O 컨트롤러가 그룹 단위로 자원 사용량을 계측하고 제한한다.",
  "params": {
    "layers": [
      {
        "id": "procs",
        "title": "소속 프로세스 그룹",
        "tone": "primary",
        "nodes": [
          {
            "id": "pa",
            "label": "프로세스 A",
            "detail": "동일 cgroup에 배치됨"
          },
          {
            "id": "pb",
            "label": "프로세스 B",
            "detail": "동일 cgroup에 배치됨"
          }
        ]
      },
      {
        "id": "cg",
        "title": "cgroup 계층",
        "tone": "warning",
        "nodes": [
          {
            "id": "cgroup",
            "label": "cgroup",
            "detail": "프로세스 집합의 자원 회계와 제한 단위",
            "tone": "warning"
          }
        ]
      },
      {
        "id": "ctrl",
        "title": "자원 컨트롤러",
        "tone": "success",
        "nodes": [
          {
            "id": "cpu",
            "label": "CPU 컨트롤러",
            "detail": "quota / weight 제어"
          },
          {
            "id": "mem",
            "label": "메모리 컨트롤러",
            "detail": "사용량 계측 및 상한 제한"
          },
          {
            "id": "io",
            "label": "I/O 컨트롤러",
            "detail": "블록 입출력 자원 정책 적용"
          }
        ]
      }
    ],
    "flows": [
      {
        "from": "pa",
        "to": "cgroup",
        "label": "소속"
      },
      {
        "from": "pb",
        "to": "cgroup",
        "label": "소속"
      },
      {
        "from": "cgroup",
        "to": "cpu",
        "label": "CPU 정책"
      },
      {
        "from": "cgroup",
        "to": "mem",
        "label": "메모리 정책"
      },
      {
        "from": "cgroup",
        "to": "io",
        "label": "I/O 정책"
      }
    ]
  }
}
```

네임스페이스는 프로세스가 보는 이름과 자원 관점을 나누고, cgroup은 묶인 프로세스들의 자원 사용을 측정·제어한다.
