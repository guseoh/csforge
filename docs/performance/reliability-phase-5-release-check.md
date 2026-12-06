# Phase 5 — 배포 버전 확인 복구 (첫 번째 Slice)

[Issue #366](https://github.com/guseoh/csforge/issues/366). 기준 main 5d69f1413c0b00114c51e0bb54b7d61fbca5ab71. Phase 4 PR #365 병합 전에도 독립적으로 진행할 수 있는 CSR/PWA 변경이다. SSR/positive TTL 활성화는 하지 않는다.

## 문제와 선택

기존 AppUpdatePrompt는 라우트 변경, focus, 주기 타이머에서 build-info.json을 요청한다. 여러 이벤트가 겹치면 요청이 중복될 수 있고, timeout이 없으며 HTTP 200의 잘못된 sourceSha는 확인된 동일 버전과 같은 false로 해석되어 기존 mismatch 표시를 지울 수 있다. 네트워크가 복구되어도 focus나 다음 주기 전까지 확인하지 않을 수 있다.

- 유효한 40자리 SHA 응답만 동일/상이 판단에 사용한다. HTTP 오류, JSON 오류, UNKNOWN, offline, timeout은 기존 확인 상태를 유지한다. 초기 상태를 mismatch로 추정하지 않는다.
- 컴포넌트 단위 single-flight와 5초 AbortSignal.timeout을 적용한다. 응답 본문 읽기도 같은 fetch signal에 연결된다. 완료 후 다음 요청 가능, 강제 polling·자동 reload 없음. 검증 가능한 SHA가 없는 local build는 버전 비교를 생략한다.
- online 이벤트에서도 기존 업데이트 확인을 호출한다. 서비스 워커 활성화와 quiz flush·Import 차단 정책은 변경하지 않는다.

## 검증

Vitest 회귀를 추가했다: 요청 합치기, 완료 후 재요청, 유효한 동일/상이 응답, 실패 및 잘못된 응답 뒤 기존 drift 유지, local UNKNOWN. Timeout 예외는 mock이며 실제 5초 abort 전송·실제 구/신 배포 브라우저·offline reconnect는 후속 검증 대상이다. 독립 실행은 아직 수행하지 않았다. CI 결과는 PR의 해당 SHA checks를 확인한다.

## 남은 Phase 5 범위

실제 서로 다른 SHA의 PWA update/lazy chunk/오프라인 복구, Quiz·Note draft 및 update 경합, API timeout/retry/인증 오류·복구, V22 운영 계약의 검증 및 미채택 SSR pilot 경계. 이번 변경은 전체 Phase 5 완료를 의미하지 않는다.
