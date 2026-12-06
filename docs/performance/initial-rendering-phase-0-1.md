# 초기 렌더링과 인증 개선 기록

Phase 0~1 · 2026-12-06 · [PR #359](https://github.com/guseoh/csforge/pull/359)

기준선은 `c6d108cf`, 측정한 구현은 `c4b70cf4`다. 이 기록은 해당 커밋의 구현과 검증 결과를 설명한다. Phase 2~6의 후보는 제안 상태다. [설계 분석 CSK-0001](https://github.com/guseoh/cs/blob/main/Wiki/knowledge/CSK-0001.md)

## 해결한 문제

기존 `AuthGate`는 세션 결과가 올 때까지 상태 문구만 표시했다. 그 아래 있던 헤더, 검색, 내비게이션도 같은 응답을 기다렸다. 지연을 화면 전체에 전파하는 프런트엔드 구조를 코드와 브라우저에서 확인했다. 백엔드에서 지연이 발생하는 구간은 별도 측정 과제로 남겼다. 계정 메뉴 등은 동일한 세션 키를 다른 쿼리 정책으로 구독했고, 측정한 기준선 홈에서 세션 요청이 두 번 발생했다. [기준선 AuthGate](https://github.com/guseoh/csforge/blob/c6d108cf/frontend/src/components/AuthGate.tsx) · [기준선 Router](https://github.com/guseoh/csforge/blob/c6d108cf/frontend/src/router.tsx)

## 변경 전후 실행 흐름

- 변경 전 — 브라우저에서 SPA 시작 → `AuthGate`가 세션 요청 → 세션 응답 후 AppShell과 페이지 마운트 → 계정 메뉴의 세션 재조회와 페이지 데이터 요청. 페이지 요청이 두 번째 세션 응답을 기다리는 구조는 아니었다.
- 변경 후 — `main.tsx`가 공유 QueryClient에서 세션 요청을 시작하고 React가 AppShell을 표시한다. `AuthProvider`는 같은 요청을 구독한다. 본문이 인증 결과에 의존하는 동안 180ms 뒤 Skeleton이 나타난다. 확인 성공 후 개인 페이지를, 비로그인 결과에는 공개 페이지를 연다. 확인 실패에는 공개 페이지와 재시도 안내를 표시한다. 로그인 모달은 비로그인 결과가 확인된 뒤에만 열린다.
- 세션 만료 및 로그아웃 — Spring의 `401 UNAUTHENTICATED`를 받은 쿼리·뮤테이션은 확인된 클라우드 세션을 비로그인으로 전환하고 앱 쿼리 및 뮤테이션 캐시를 비운다. 로그아웃 성공도 같은 정리 경로를 사용한다. 인증·인가 판단은 기존 Spring Security가 수행한다.

| 코드 | 책임 |
|---|---|
| [main.tsx](../../frontend/src/main.tsx), [auth-session.ts](../../frontend/src/lib/auth-session.ts) | 문서 진입 시 세션 조회 시작, 쿼리 키와 재조회 정책 정의, 인증 해제 시 캐시 정리 |
| [AuthProvider.tsx](../../frontend/src/components/AuthProvider.tsx), [auth-session-context.ts](../../frontend/src/lib/auth-session-context.ts) | 확인 중·성공·비로그인·실패 상태 공유, 실패 후 재시도와 로그인 복귀 처리 |
| [router.tsx](../../frontend/src/router.tsx), [auth.css](../../frontend/src/auth.css) | 공통 헤더와 본문 렌더링 경계, 지연 Skeleton 및 본문 위 실패 안내 |
| [app-query-client.ts](../../frontend/src/lib/app-query-client.ts), [auth-api.ts](../../frontend/src/lib/auth-api.ts), [search-api.ts](../../frontend/src/lib/search-api.ts) | 401 오류 코드 전달과 세션 만료 처리, 인증 요청 8초 제한 |
| [LoginPage.tsx](../../frontend/src/pages/LoginPage.tsx), [WrongNotesPage.tsx](../../frontend/src/pages/WrongNotesPage.tsx), [WrongNoteDetailPage.tsx](../../frontend/src/pages/WrongNoteDetailPage.tsx) | 추가 세션 요청을 제거하고 공유 상태 사용 |

## 초기 구현의 기술 선택과 대안

| 선택지 | 판단과 트레이드오프 |
|---|---|
| 기존 CSR + 공유 TanStack Query + 본문 렌더링 경계 | 채택했다. 기존 캐시로 시작 요청과 구독을 합치며, 인증 중에도 헤더와 공개 탐색을 제공한다. 앱의 JS 초기 로딩과 개인 본문의 세션 의존은 남는다. |
| 세션을 주기적으로 또는 창 포커스마다 재조회 | 채택하지 않았다. 성공한 세션은 문서 내에서 공유하고, 새로고침·서버의 만료 응답·로그아웃으로 상태를 바꾼다. 실패한 조회는 연결 복구 또는 명시적 재시도로 다시 확인한다. 유휴 탭은 서버의 세션 만료나 다른 탭에서의 로그아웃을 즉시 감지하지 못한다. |
| 공개 홈을 먼저 열고 로그인 확인 후 대시보드로 전환 | 채택하지 않았다. 공개 첫 화면을 앞당길 가능성이 있지만 로그인 사용자에게 화면이 교체되며 공개 요청도 추가될 수 있다. 홈은 세션 확인 전 본문의 분기를 보류한다. 별도 A/B 측정은 하지 않았다. |
| 전체 화면 Skeleton 또는 문구 변경 | 채택하지 않았다. 대기 표시를 바꿀 수 있으나 헤더와 내비게이션까지 막는 구조가 남는다. 별도 측정은 하지 않았다. |
| 브라우저 저장소에서 이전 인증 상태 복원 | 채택하지 않았다. 표시를 앞당길 수 있으나 세션 만료나 권한 변경과 불일치할 수 있다. |
| SSR·SSG·ISR·CDN·프레임워크 전환 | 이번 범위에서 제외했다. 공개 본문과 원본 부하에 미칠 영향은 후속 실험 가설이다. 캐시 격리, 콘텐츠 정합성, PWA·local-first 호환 확인이 선행된다. |

## 합성 브라우저 실측

Windows 데스크톱 Chrome에서 Playwright 1.65.1로 측정했다. 각 커밋의 Vite 프로덕션 빌드를 Node.js 22.17.1로 로컬 제공했다. 뷰포트는 1440×900이고 실행마다 새 브라우저 컨텍스트를 생성했다. 서비스 워커를 차단하고 동일한 응답 fixture, 세션 지연 30/850ms, 비로그인/로그인 조합을 각 5회 측정했다. 공개 홈은 학습 영역 1개, 개인 홈은 빈 학습 이력의 대시보드와 최근 개념 응답을 사용했다. 헤더 DOM 시점은 내비게이션 시작 기준이며 첫 화면이 실제로 그려진 시점은 FCP로 별도 측정했다. API 시작·종료 시각은 Resource Timing 기준이다. 아래는 중앙값이고 시간 단위는 ms다. [실행별 원본 값](./initial-rendering-phase-0-1-measurements.jsonl)

| 세션 지연 · 인증 | 헤더 DOM | FCP | LCP | CLS | 첫 세션 응답 시간 | 세션 호출 수 | 전체 API 호출 수 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 30ms · 비로그인 | 151 → 99 | 132 → 152 | 500 → 528 | 0.021 → 0 | 35 → 37 | 2 → 1 | 3 → 2 |
| 30ms · 로그인 | 140 → 103 | 112 → 152 | 496 → 516 | 0.021 → 0 | 36 → 36 | 2 → 1 | 4 → 3 |
| 850ms · 비로그인 | 950 → 101 | 104 → 160 | 1312 → 1292 | 0.021 → 0 | 853 → 860 | 2 → 1 | 3 → 2 |
| 850ms · 로그인 | 957 → 105 | 104 → 152 | 1320 → 1300 | 0.021 → 0 | 860 → 857 | 2 → 1 | 4 → 3 |

850ms 로그인 조건에서 기준선 세션 요청 구간은 80~937ms, 대시보드 요청 시작은 1265ms였다. 개선 후 세션 요청과 헤더 렌더링이 겹쳤다. 세션 요청 구간은 74~931ms, 헤더 DOM은 105ms, 대시보드 요청 시작은 1250ms였다. 각 시점은 독립 중앙값이다.

기준선의 첫 페인트에는 로그인 확인 문구가 포함될 수 있다. 네 조건의 FCP는 20~56ms 늦어졌다. 빠른 세션 조건에서 LCP는 20~28ms 늦어졌고, 느린 조건에서는 20ms 앞당겨졌다. 합성 실험에서 확인한 효과는 헤더 대기와 중복 조회 감소이며, 운영 지연이나 비용 개선은 별도 측정이 필요하다.

## 장애·실패·동시성 검증

| 시나리오 | 확인한 결과 |
|---|---|
| 시작 요청과 React 구독이 겹침 | QueryObserver 회귀 테스트에서 진행 중인 요청을 공유했다. 브라우저에서는 로그인/비로그인 홈 모두 메뉴를 열어도 세션 추가 요청이 없었다. |
| 보호 URL 직접 진입, 새로고침, 로그인 복귀 | 확인 중 개인 API 및 로그인 모달이 열리지 않았다. 모의 OAuth 리다이렉트 후 `/review`의 검색 조건과 해시가 보존됐다. 거부 계정과 LOCAL 응답도 확인했다. |
| 인증 API 503, 연결 실패, 장기 지연 | 공개 화면을 유지하고 재시도 중 요청 버튼을 비활성화했다. 10초 지연 응답을 사용한 검사에서 약 8.3초에 실패 상태로 돌아왔다. |
| 만료된 세션과 로그아웃 실패·성공 | 검색 API의 401 후 공개 검색으로 전환했다. 쿼리와 뮤테이션에서 캐시 제거를 단위 테스트했다. 로그아웃 실패 시 개인 화면이 유지됐고, 성공 후 보호 화면으로 탐색할 때 개인 API 호출이 차단됐다. |
| 권한 거부 또는 LOCAL 응답 | 403이나 LOCAL의 401을 클라우드 세션 만료로 해석하지 않는 단위 테스트가 통과했다. |

`npm run build`와 `npm test` 120개 파일·1,107개 테스트가 통과했다. Chromium에서 1440×900, 1280×900, 850×900의 흐름을 확인했다. 구현 커밋의 GitHub 저장소 검증과 시각 QA가 통과했고, Vercel Preview의 실제 비로그인 홈에서 세션 1회와 공개 학습 영역 1회를 관측했다. [회귀 테스트 코드](../../frontend/src/lib/app-query-client.test.ts) · [저장소 검증](https://github.com/guseoh/csforge/actions/runs/47614788836) · [시각 QA](https://github.com/guseoh/csforge/actions/runs/47614788800)

### 실패한 시도와 수정

- 첫 인증 재시도 구현에서는 빈 세션 캐시를 재조회할 때 TanStack Query가 `pending`으로 바뀌면서 공개 본문이 내려갔다. 브라우저 검사에서 재시도 버튼이 사라지는 상황을 재현했다. 이전 오류 시각을 사용해 실패 UI와 공개 본문을 재시도 완료까지 유지했고, 브라우저 재검증에서 통과했다. [수정 커밋](https://github.com/guseoh/csforge/commit/5cb9348a)
- 초기 시각 검토에서는 Skeleton이 좁은 선으로 렌더링됐고, 850px 화면에서 오류 안내가 본문과 나란히 배치되어 읽기 영역을 좁혔다. Skeleton 너비를 지정하고 안내를 본문 위로 옮겼다. 수정 후 시각 확인과 안내 위치 검사를 통과했다. [안내 위치 수정](https://github.com/guseoh/csforge/commit/c4b70cf4)
- 첫 기준선 실행에서는 대시보드의 최근 개념 API에 배열을 반환해 `items` 응답 계약과 불일치했다. fixture를 수정해 기준선 전체를 다시 수집했으며 실패 실행은 중앙값에 포함하지 않았다. 구현 검증 중 병렬 실행에서 기존 Java 시각화 테스트가 한 차례 시간 초과됐고, 해당 테스트 단독 실행과 최종 프런트엔드 전체 실행에서 통과했다. 시간 초과 원인은 확정하지 않았다.

## 남은 검증과 후속 기록

실제 Google OAuth 교환, 실사용 Web Vitals, 모바일 기기, 운영 세션 지연·Cloud Run cold start·DB 부하, 탭 간 만료 전파 및 진행 중인 변경 요청과 로그아웃의 경합은 미검증이다. 합성 실험의 다섯 회 중앙값으로 p95나 비용 감소를 추정하지 않는다.

- Phase 2 — 공개 API와 개인 API의 캐시 격리를 먼저 검증한 뒤 ETag·304 및 HIT/MISS를 측정한다.
- Phase 3 — Phase 2의 캐시 키와 TTL 후보를 기준으로 Import의 commit·rollback·no-op 및 갱신 순서를 검증한다.
- Phase 4 — Phase 2~3 결과를 바탕으로 한정된 공개 Concept에서 Hybrid 파일럿을 평가한다. PWA navigation fallback과 local-first 경로도 검증한다.
- Phase 5 — Phase 3의 정합성 계약과 Phase 4에서 선택한 렌더링 경계를 기준으로 동시 만료, 이벤트 역전, 장애 fallback을 재현한다.
- Phase 6 — Phase 0의 기준선과 구현된 실험의 결과를 비교해 성능·비용·복잡도와 ADR 후보를 기록한다.

각 후속 Phase에서 PR 본문은 문제·변경·판정·결과를 요약하고 관련 문서에 연결한다. 문서에는 기준/실험 커밋과 코드 책임, 전후 흐름, 대안과 기각 이유, 환경·데이터·반복 수·원본 측정값, 장애 및 경합 시나리오와 결과를 남긴다. 구현한 사실, 실측, 가설, 미검증 항목을 구별하고 실패한 실험은 원인과 재검증 결과를 함께 남긴다.

## PR #359 리뷰 반영

이 절은 초기 구현 기록에 이은 리뷰 수정 근거다.

초기 구현의 요청 공유와 본문 경계는 유지했다. 성공한 클라우드 세션은 60초 동안 신선한 상태로 사용하고, 오래된 상태에서 탭이 다시 보이거나 연결이 복구되면 동일한 키로 세션을 확인한다. 이전 확인에 실패했다면 탭 전환·재연결 또는 버튼으로 다시 확인한다. 이전에 확인한 소유자 화면은 백그라운드 재검증이 진행되는 동안 유지한다. 재검증이 비로그인·거부 계정·실패를 반환하면 개인 화면을 내리고 앱 캐시를 제거한다. LOCAL 성공 응답은 포커스·재연결 재검증 대상에서 제외한다.

| 검토한 선택지 | 판단과 트레이드오프 |
|---|---|
| 무기한 세션 캐시와 다음 개인 API의 401만 감지 | 초기 요청은 적지만 유휴 탭의 개인 화면이 계속 남을 수 있다. |
| 60초 신선도 + 오래된 탭 포커스·재연결에서 재검증 | 채택했다. 최초 조회를 공유하면서 세션을 다시 확인할 기회를 만든다. 탭 간 즉시 전파나 고정 주기 폴링은 추가하지 않았으므로 계속 열린 탭은 다음 트리거 또는 개인 API의 401을 기다린다. |
| Query·Mutation 오류 콜백에서만 만료 처리 | 노트와 퀴즈 자동 저장처럼 훅 바깥에서 직접 호출하는 API를 놓친다. 같은 출처의 개인 API가 반환하는 Spring의 `401 UNAUTHENTICATED`를 공통 HTTP 계층에서 처리한다. 403과 LOCAL 동작은 유지한다. |
| 로그아웃 때 캐시 제거만 수행 | 이미 시작한 응답의 완료 콜백은 남는다. 세션 세대를 확인해 이전 응답의 캐시 업데이트·이동·초안 삭제를 차단한다. 서버에서 완료한 변경은 남을 수 있으므로 다시 인증한 후 서버 상태를 재조회하고 로컬 초안을 복구한다. |

[app-query-client.ts](../../frontend/src/lib/app-query-client.ts)는 세션 상태의 전환을 관찰하고, [http.ts](../../frontend/src/lib/http.ts)는 요청 시 확인한 세션이 응답 시점에도 유효한지 검사한다. [use-session-mutation.ts](../../frontend/src/lib/use-session-mutation.ts)는 사용자 입력에 따른 Mutation의 세대와 완료 시점을 검증한다. 노트 및 퀴즈 저장 코디네이터는 대기열에 있던 이전 세션의 작업을 보내거나 이전 완료를 새 초안의 확인으로 처리하지 않는다. 초안은 기존 로컬 저장 키에 유지한다. 브라우저가 받기 전에 서버가 상태를 확정했는지는 클라이언트에서 판정할 수 없다.

회귀 테스트는 60초 이내 포커스에서 세션 1회 유지, 오래된 탭의 로그아웃·로그인 반영, 재연결과 세션 오류에서 복구, TanStack Query를 거치지 않는 노트·퀴즈 답안·위치 저장의 401, 직접 검색의 401, LOCAL·403 예외, 로그아웃 후 오래된 응답과 Mutation 완료를 검사한다. 실제 OAuth 교환, 운영 지연, 백엔드 확정 작업의 취소, 탭 간 즉시 전파는 이 검증 범위에 포함되지 않는다. [세션 회귀 테스트](../../frontend/src/lib/app-query-client.test.ts) · [Mutation 경합 테스트](../../frontend/src/lib/use-session-mutation.test.ts) · [브라우저 검증 코드](../../frontend/scripts/auth-review-browser-qa.mjs)

### 재현 절차

Node.js 22와 Chrome을 사용한다. 기준선 `c6d108cf`와 측정할 PR 커밋을 각각 체크아웃한다. 두 체크아웃의 `frontend`에서 아래를 실행해 빌드에 실제 Git SHA를 남긴다.

```powershell
npm ci
$env:VERCEL_GIT_COMMIT_SHA = git rev-parse HEAD
npm run build
```

PR 체크아웃의 `frontend`에서 기존 브라우저 QA와 같은 의존성을 준비하고 기준선과 PR 빌드를 각각 측정한다. `$baselineFrontend`는 별도 기준선 체크아웃의 `frontend` 절대 경로다. 스크립트는 빌드에 들어 있는 SHA가 인수와 일치하는지 확인한다.

```powershell
npm install --no-save --ignore-scripts playwright@1.65.1
$baselineSha = git -C $baselineFrontend rev-parse HEAD
$reviewSha = git rev-parse HEAD
node scripts/initial-rendering-perf.mjs (Join-Path $baselineFrontend 'dist') $baselineSha > baseline.jsonl
node scripts/initial-rendering-perf.mjs dist $reviewSha > review.jsonl
```

고정 fixture, 1440×900, 새 컨텍스트, 30/850ms 지연과 로그인 여부별 5회 실행을 스크립트에 포함했다. JSONL의 `waterfall`은 경로, 시작, 종료, 응답 시간 순서다. `shell`은 헤더 DOM 시점이다. 최종 SHA의 재측정 수치와 초기 요청 수는 [PR #359](https://github.com/guseoh/csforge/pull/359)에 기록한다. [측정 코드와 fixture](../../frontend/scripts/initial-rendering-perf.mjs)

자동 저장·로그아웃 경합을 브라우저에서 재현하려면 같은 `frontend` 디렉터리에서 아래 세 명령을 각각 별도 터미널에서 실행한다.

```powershell
node scripts/ui-mock-api.mjs --port 18149
```

```powershell
$env:VITE_API_PROXY_TARGET = 'http://127.0.0.1:18149'
npm run preview -- --host 127.0.0.1 --port 18150 --strictPort
```

```powershell
$env:UI_QA_ORIGIN = 'http://127.0.0.1:18150'
node scripts/auth-review-browser-qa.mjs
```
