---
kind: concept
contentKey: operating-systems.core.threads.thread-pool
topicContentKey: operating-systems.core.threads
slug: thread-pool
title: "스레드 풀(Thread Pool)"
summary: "작업 스레드 재사용·대기열·거부 정책을 처리 용량이 제한된 실행 시스템 관점에서 설명한다."
level: 1
status: PUBLISHED
displayOrder: 90
references:
  - url: "https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html"
    title: "Java SE 25 API: ThreadPoolExecutor"
    referenceType: OFFICIAL
    language: en
    displayOrder: 1
---
# 스레드 풀(Thread Pool)

스레드 풀은 작업마다 새 플랫폼 스레드를 만드는 대신 **관리하는 작업 스레드(worker)를 필요에 따라 생성하거나 재사용**하는 실행 구조다. 예를 들어 Java의 `ThreadPoolExecutor`는 작업 도착 시 core worker를 생성할 수도 있고 별도 설정으로 미리 시작할 수도 있으므로, 모든 worker가 항상 미리 생성되어 있어야 하는 것은 아니다. 생성·종료 비용을 줄이는 효과도 있지만, 더 중요한 역할은 동시에 실행할 작업 수에 명확한 경계를 두는 데 있다.

![작업자 두 명과 유한 대기열을 가진 스레드 풀의 작업 수용 한계](/learning/operating-systems/thread-pool-admission.svg)

모든 작업 스레드가 바쁘면 새 작업은 즉시 실행되지 않는다. 대기열에서 차례를 기다리거나, 대기열까지 가득 찼다면 받아들일지 거부할지를 정한 정책의 영향을 받는다.

### 작업 스레드 수와 대기열은 서로 다른 두 경계다

작업 스레드 수는 동시에 실행할 수 있는 작업 수를 제한한다. 대기열은 당장 실행하지 못하는 작업을 저장한다.

처리 가능한 속도보다 작업이 더 빠르게 들어오면 대기열은 계속 길어진다. 대기열을 무한히 키운다고 과부하가 사라지는 것은 아니다. 과부하 비용이 **거부 대신 더 긴 대기 시간과 더 큰 메모리 사용량으로 이동할 뿐**이다.

```csforge-viz
{
  "version": 2,
  "family": "diagram",
  "preset": "flow",
  "title": "요청 도착 속도가 처리 속도를 초과할 때 발생하는 대기열 누적 흐름이다",
  "description": "스레드 풀의 처리 속도보다 작업 도착 속도가 빠르면 대기열이 계속 길어지고 결과적으로 개별 요청의 대기 시간이 급격히 증가한다.",
  "params": {
    "direction": "vertical",
    "steps": [
      {
        "id": "rate",
        "label": "도착 속도가 처리 속도를 초과",
        "badge": "과부하 유입",
        "detail": "워커 스레드가 소비하는 속도보다 새 작업이 빠르게 들어온다.",
        "tone": "warning"
      },
      {
        "id": "queue",
        "label": "작업 대기열 증가",
        "detail": "미처리 작업이 큐에 계속 쌓이며 메모리와 경계 압박이 커진다.",
        "tone": "danger"
      },
      {
        "id": "latency",
        "label": "대기 시간 증가",
        "detail": "큐 뒤쪽 작업의 응답 지연이 길어져 타임아웃 위험이 높아진다.",
        "tone": "danger"
      }
    ]
  }
}
```

그래서 크기가 제한된 대기열과 거부·역압(backpressure) 정책은 단순한 실패 처리가 아니라 **시스템이 감당할 수 있는 실행량의 경계를 드러내는 장치**다.

### 풀 내부의 작업이 서로의 완료를 기다리면 진행이 멈출 수 있다

모든 작업 스레드가 부모 작업에 점유된 상태에서, 각 부모 작업이 같은 풀에 제출한 자식 작업의 완료를 동기적으로 기다린다고 하자. 자식 작업은 대기열에 들어가 있지만 이를 실행할 빈 작업 스레드가 없으므로 부모도 끝날 수 없다.

이 상황은 락의 순환 대기가 없어도 발생할 수 있다. **제한된 실행 자원이 모두 부모 작업에 점유된 채 그 부모가 같은 자원을 필요로 하는 자식 작업을 기다리기 때문**이다.

스레드 풀의 핵심은 단순한 스레드 재사용이 아니라 **작업 스레드 수와 대기열로 동시 실행량을 제한하고, 처리 용량을 넘긴 부하를 어디에서 기다리게 하거나 거부할지 결정하는 실행 시스템**이라는 점이다.