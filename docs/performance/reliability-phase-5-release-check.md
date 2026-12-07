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

## 2차 변경 — CI 회귀 및 업데이트 활성화 경합

첫 HEAD a39ef84a의 [Repository Validation](https://github.com/guseoh/csforge/actions/runs/47645634725)은 Frontend validation에서 실패했다. 로그의 AppUpdatePrompt 테스트 2건은 ReferenceError: __CSFORGE_CLIENT_SHA__ is not defined였다. build-time define을 렌더 시점에 사용하면서 테스트 환경에 정의되지 않은 상수를 읽은 회귀다. typeof 검사 후 UNKNOWN fallback을 적용한다. Visual QA 및 backend 검증은 성공했다.

Worker 활성화와 실제 reload를 분리했다. 기존에는 활성화 전 한 번만 저장 상태를 검사했으나 비동기 활성화 중 새 Quiz 편집/제출/Import가 시작될 수 있다. 활성화 전후 flush 및 blocker 확인을 수행하며 실패하면 현재 탭을 유지한다. 활성화된 worker는 다시 활성화하지 않고 사용자가 재시도할 수 있다. 클릭 중복은 ref로 차단한다. 등록된 Quiz flusher는 pending count가 0이어도 호출하여 React snapshot의 지연을 줄이고, pending인데 flusher가 없으면 실패로 판단한다. 이는 UI snapshot 기반 보수적 방어이며 전역 원자적 잠금, 서버 롤백 또는 다중 탭 저장 동기화를 보장하지 않는다. Note의 기존 브라우저 draft 정책 유지. 실제 구/신 빌드, 브라우저 저장 복구, 활성화 중 자산 정리 및 매우 짧은 React effect 게시 경합은 후속 검증 대상.

회귀 테스트를 추가했으며 최신 CI 성공 전 완료로 판단하지 않는다.

## 3차 변경 — 읽기 요청 실패 경계

공통 HTTP request에 GET/HEAD 기본 12초 제한을 추가했다. 기존 auth 8초 및 호출자가 제공한 취소/시간 제한은 우선한다. 쓰기 요청에는 새 제한을 일괄 적용하지 않는다. timeout 또는 연결 단절 후 서버 커밋 여부를 클라이언트가 알 수 없기 때문이다. TanStack Query 기본 retry는 최대 2회, HTTP 408/500/502/503/504 및 TypeError/TimeoutError만 대상으로 제한한다. 4xx(408 제외), 429, 인증 세대 변경, 명시적 abort, JSON 구문 오류는 자동 재시도하지 않는다. 429 Retry-After 자동 처리나 개별 장시간 읽기 SLA는 도입하지 않는다. Session query retry=false와 Mutation retry=false 유지. GET 12초는 검증용 초기 정책으로 운영 SLA가 아니며 최대 3번 시도 및 backoff 전체 deadline과는 구분한다. TypeError는 브라우저 네트워크 오류의 일반 표현으로 다른 TypeError와 완전히 구분할 수 없다. 회귀 테스트를 추가했다. 실제 장애 주입, 느린 DB/네트워크 및 응답 중단 측정은 후속 검증한다.

중간 HEAD bc295e63의 [Visual QA](https://github.com/guseoh/csforge/actions/runs/47652891188)는 새 reload 콜백이 기존 세 테스트에서 누락되어 TS2345로 실패했다. 기존 테스트 호출부 전체를 새 계약에 맞춰 교정했다. 최신 HEAD CI가 최종 근거다.

## 4차 변경 — Service Worker 등록과 reload 책임 통합

설치 버전 [vite-plugin-pwa v0.21.2 register.ts](https://github.com/vite-pwa/vite-plugin-pwa/blob/v0.21.2/src/client/build/register.ts)를 확인했다. prompt 모드에서도 waiting 이벤트에서 Workbox controlling 리스너를 추가하며 event.isUpdate일 때 window.location.reload()를 직접 호출한다. clientsClaim=false만으로 이 경로가 발생하지 않는다고 보장할 수 없다. 따라서 기존 가상 registerSW를 제거하고 production에서 native navigator.serviceWorker.register('/sw.js')로 등록한다. VitePWA injectRegister=false, 기존 generateSW 및 prompt/skipWaiting=false/clientsClaim=false/manifest/precaching 유지. 설치·대기 worker의 상태만 관찰하고 사용자 승인 시 대기 worker에 SKIP_WAITING 메시지를 전송한다. 등록 실패는 일반 온라인 앱을 막지 않으며 상태 리스너는 cleanup한다. 기존 Worker의 이전 탭 동작, 첫 설치/업데이트/다중 탭, 실제 구·신 SHA 및 PWA 설치 상태는 실제 브라우저 검증 대상이다. 단위 테스트는 waiting 상태 발견/활성화 후 해제/cleanup을 검사한다.

## CI 교정 — Vite 환경 타입

HEAD aa89cfef의 Repository Validation 47653354851 및 Visual QA 47653354863은 `import.meta.env.PROD`의 타입 선언 누락(TS2339)으로 실패했다. 기존 vite-env.d.ts에는 vite-plugin-pwa/client만 참조되어 있었다. 표준 vite/client 타입 참조를 추가하고 runtime gate는 그대로 유지한다.

## 실제 SHA 브라우저 회귀 harness

PWA release recovery QA는 PR base/head를 별도 checkout하고 각 SHA를 VERCEL_GIT_COMMIT_SHA에 넣어 실제 production-mode dist를 생성한다. 동일 loopback origin에서 정적 파일 공급 디렉터리를 바꾸고 Chromium의 실제 Service Worker 설치·대기·활성화·탭 reload를 확인한다. 기존 mock API를 사용하되 Quiz/Note 저장은 실패/복구를 제어하는 합성 상태를 사용한다. old→new 전환, new→old 전환 중 Note draft 복구, Quiz offline/reload 복구를 자동 검증 대상으로 추가했다. 결과 JSONL/실패 screenshot을 CI artifact로 남긴다. 실제 운영 배포·OAuth·Spring 저장 트랜잭션·다중 탭 동시 편집·lazy chunk 실패·HTTP 실제 timeout 검증은 아직 별도 범위다. harness 작성 시점에는 실행 전이며 최신 workflow 결과를 확인해야 한다.

## 2026-12-07 Phase 4 병합과 PWA 브라우저 실패 교정

Phase 4 #365가 0bf08811로 squash merge됐다. Phase 5를 최신 main과 통합하며 유일한 중복 변경 파일 vite.config.ts의 Pilot mode/SSR routing/denylist를 보존하고 injectRegister=false를 결합한다. 7eceef85의 Repository Validation, Visual QA, Vercel은 성공했으나 PWA QA 47657147976은 old-build-controlled 및 old-to-new-worker-activation 기록 이후 Note rollback의 load 대기에서 실패했다. 실패 artifact 15990687590의 실제 screenshot에서 개인 노트 native modal dialog가 열린 채였음을 확인했다. Drawer.tsx는 showModal()을 사용하므로 배경 업데이트 버튼 클릭을 막을 수 있다. 원인 후보인 테스트 순서를 교정하여 노트 닫기 및 draft 보존 assertion 후 업데이트 버튼을 누른다. 기존 reload/draft assertion을 제거하지 않는다. 추가로 network build-info 외에 실제 index entry script 경로를 비교하고 worker 상태 및 prompt를 실패 시 기록한다. 이 교정의 통과 여부는 새 통합 HEAD CI에서 확인해야 한다. Phase 5는 미완료다.

## 2026-12-07 재검증 실패 — 복원 자동 저장과 테스트 순서 경합

통합 HEAD 5888ef16의 [PWA recovery QA 47740012370](https://github.com/guseoh/csforge/actions/runs/47740012370)에서 실제 old/new JS entry 전환을 통과했다. 실패 위치는 pwa-release-browser-qa.mjs:165의 다시 저장 버튼 대기다. 그보다 앞선 rollback entry 및 복원된 note 내용 assertion은 성공했다. [실패 artifact 16026060438](https://github.com/guseoh/csforge/actions/runs/47740012370/artifacts/16026060438)의 screenshot에는 정확한 초안 phase5-note-offline과 저장됨 상태가 보였다. useConceptNotePersistence는 dirty draft 복원 시 800ms 뒤 자동 저장을 예약한다. 기존 테스트가 failWrites=false로 먼저 복구한 후 오류 전용 다시 저장 버튼을 기다렸으므로, 정상 자동 저장 성공으로 버튼이 나타나지 않아 timeout이 발생했다. 제품의 update/restore 동작은 이 실패의 원인이 아니다.

테스트를 명시적 상태 순서로 교정한다. rollback과 초안 복원을 확인하고 장애를 유지한 채 복원 후 자동 저장 실패 UI 및 저장되지 않은 fixture 상태·localStorage draft를 확인한다. 이후에만 장애를 해제하고 다시 저장 클릭, 실제 PUT 200 응답 본문, fixture 서버의 저장 내용, localStorage 정리를 모두 검증한다. 별도 중간 JSONL 증거를 추가했다. sleep 증가·assertion 제거·실패 무시는 사용하지 않았다. 제품 구현은 변경하지 않는다. 최신 SHA CI 결과 전에는 최종 통과나 Phase 5 완료로 표시하지 않는다.

## 2026-12-07 — 브라우저 복구 검증 성공 및 Lazy Chunk 경계 감사

HEAD 8d2e193b의 [PWA QA 47740809206](https://github.com/guseoh/csforge/actions/runs/47740809206)에서 old/new JS entry 전환, rollback entry 및 note 복원, 장애 중 초안 유지, PUT 200·draft 제거, Quiz offline/reload의 여섯 JSONL scenario가 모두 성공했다. [Artifact 16025512927](https://github.com/guseoh/csforge/actions/runs/47740809206/artifacts/16025512927). Repository Validation 47740809413, Visual QA 47740809236 및 Vercel도 success. 단, Quiz 복구는 rollback 후 base build에서 수행했으며 새 코드의 다중 탭·lazy chunk까지 검증한 것은 아니다.

설치된 TanStack Router v1.132.0의 [lazyRouteComponent.tsx](https://github.com/TanStack/router/blob/v1.132.0/packages/react-router/src/lazyRouteComponent.tsx)를 직접 확인했다. module-not-found 에러에서 sessionStorage marker를 기록하고 render 중 window.location.reload()를 실행한다. 기존 RouteErrorPage와 PWA 저장 보호를 우회할 수 있다. 19개 lazy importer는 chunk 오류를 원인(cause)을 보존한 RouteModuleLoadError로 감싸고 기존 Router preload contract를 유지한다. Error boundary는 배포 변경을 단정하지 않고 연결 확인/명시적 복구를 안내한다. reload는 기존 applyPwaUpdate의 전후 저장 검사와 waiting worker 활성화 경계를 재사용한다. 에러 경계에서 이미 unmount된 작업이나 다른 탭의 서버 commit을 원자적으로 보호한다고 주장하지 않는다. 단위 테스트와 실제 head 빌드의 route module 404 주입→동일 document 유지→명시적 클릭 복구 브라우저 테스트를 추가했다. 최신 CI 및 실제 장애 테스트 결과 확인 필요. SSR Pilot preload 동작과 운영 CSR을 그대로 유지한다.

## 다중 탭 활성화와 명시적 복구

다른 탭에서 Worker 활성화가 끝나면 기존 탭에는 waiting worker가 없어 release mismatch 표시만 남을 수 있다. 기존 재확인 버튼만으로는 최신 화면 전환이 불가능할 수 있으므로, 검증된 mismatch에서 사용자가 선택하는 guarded reload 경로를 추가했다. controllerchange는 release identity 확인만 요청하고 reload를 호출하지 않는다. 다른 탭의 활성화 중이면 완료를 기다리며, 설치 중에는 안전하게 재시도를 요구한다. 최신 Worker나 서버 가용성을 보장하는 것은 아니며 reload 후에도 drift이면 다시 확인할 수 있다.

실제 head artifact를 사용하는 두 Chromium 탭에서 Quiz 저장 실패와 draft 보존, 한 탭의 rollback 승인, 다른 탭의 document/entry 보존과 update blocker, 저장 성공 이후 명시적 reload와 서버 답안 복원 테스트를 추가했다. 같은 노트/답안을 두 탭에서 동시 편집하는 동기화 문제는 범위 밖이다. 기존 old→new, rollback, note/quiz recovery 테스트를 유지한다. 새 CI 결과가 최종 근거다.

## 2026-12-07 — API 및 인증 장애 주입

4d4b180f의 전체 CI 및 PWA QA 47742572775 통과, 실제 브라우저 10개 scenario 확인 (artifact 16027060178). Phase 5 운영 SSR/positive TTL 보류 유지. 기존 HTTP 12초 읽기 deadline과 최대 두 번의 일시 오류 retry, 인증 8초·retry=false, mutation retry=false를 바꾸지 않는다.

AuthController/AuthSessionResponse의 LOCAL/owner/anonymous/denied 계약에 따라 frontend getAuthSession에 runtime shape/상태 조합 검증을 추가했다. 문자열 authenticated, 잘못된 mode, owner email 누락 등 잘못된 200 응답은 error이며 anonymous나 owner로 추정하지 않는다. 서버 인증 권한 검사를 대체하지 않는다. 기존 auth query error 시 private cache/generation 정리 동작을 유지한다.

기존 실제 base/head PWA harness의 마지막에 head 생산 빌드 + 별도 Chromium context(SW 차단) + loopback HTTP fault 주입을 추가했다. 실제 503 2회→200, 404→수동 retry, 12초 hang→connection close/재시도, private response 중도 disconnect, auth 8초 hang→잘못된 200→명시적 재확인, owner session 503→public fallback→새로운 private query, private 401→재인증, note 503→draft 보존 및 수동 retry를 검사한다. 서버 요청 시각·종료 시각·요청 횟수 및 결과 JSONL을 보존한다. API는 합성 origin이고 Google OAuth나 PostgreSQL 장애의 운영 실측이 아니다. 새로운 테스트는 작성했으나 이 커밋의 CI 결과를 확인하기 전 통과로 판단하지 않는다.

## 2026-12-07 — PostgreSQL 복원 및 readiness 장애 실험

기존 V21→V22 migration, restricted Content Sync DML 및 rollback/철회 테스트는 유지한다. 실제 Cloud profile Tomcat/PostgreSQL 16.4 Testcontainers의 CloudPublicCacheTransportIntegrationTest에 두 회귀를 추가한다. (1) 격리 DB에서 canonical title과 revision counter rewind를 SQL로 모델링하여 이전 generation/revision의 validator 충돌 조건을 만든 뒤, 트래픽 허용 전에 generation 회전, 폐기된 태그 200·새 태그 304·이전 representation v0 태그 200·게시 철회 404/no-store를 확인한다. 실제 pg_dump/restore 및 Neon failover는 아니며 운영에서는 트래픽 격리 후 관리자 수행이 필요하다. (2) 동일 격리 DB의 관리자 connection을 남긴 채 ALLOW_CONNECTIONS false와 pg_terminate_backend로 pool connection을 실제 끊는다. readiness 503, 공개 요청 5xx 및 ETag 부재를 확인하고 finally에서 재접속 허용, bounded recovery 후 readiness 200 및 조건부/전체 읽기 304/200을 확인한다. 운영 DB·운영 트래픽에는 적용하지 않는다. readiness는 DB connection 상태 검사이며 generation rotation 완료를 자동 보장하지 않는다. 새 CI에서 실행 결과를 검증해야 한다.

## 2026-12-07 — PostgreSQL 장애 주입 관리 연결 교정

HEAD 378f6bf3의 [Repository Validation 47745248874](https://github.com/guseoh/csforge/actions/runs/47745248874)는 Backend tests에서 289개 중 1개 실패/3개 skip이었다. readinessAndPublicReadRecoverAfterIsolatedDatabaseConnectionOutage에서 PostgreSQL이 `ERROR: cannot disallow connections for current database`를 반환했다. 장애 주입 관리 연결이 대상 application DB 자체에 연결되어 있었으므로 ALLOW_CONNECTIONS false 명령이 거부됐다. 나머지 PWA & API QA 47745248766, Visual QA 47745248844, Vercel은 성공했다.

동일 Testcontainers 인스턴스의 postgres maintenance DB에 별도 관리 연결을 열고 current_database()를 확인한다. pg_stat_activity의 datname은 정확한 격리 application DB 이름으로 바인딩하여 application client backend만 종료한다. 실제 종료 성공 및 1개 이상의 종료를 확인한다. 기존 readiness 503/public 5xx/ETag 부재, finally에서 ALLOW_CONNECTIONS true 복원 및 readiness 200/304/200 검증은 그대로 유지한다. 운영 코드, DB 설정, Timeout, 검증 조건을 완화하지 않았다. 새 HEAD CI 통과 여부는 재실행 결과로 판단한다.
