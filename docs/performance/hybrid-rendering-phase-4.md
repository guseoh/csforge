# Phase 4 — 공개 Concept Hybrid Rendering Pilot

[Issue #364](https://github.com/guseoh/csforge/issues/364) · [CSK-0001](https://github.com/guseoh/cs/blob/main/Wiki/knowledge/CSK-0001.md) · [Phase 0–1](./initial-rendering-phase-0-1.md) · [Phase 2](./public-http-cache-phase-2.md) · [Phase 3](./content-consistency-phase-3.md)

## 질문과 실행 흐름

Phase 3에서 AppShell과 세션 확인은 병렬이었다. 공개 Concept 요청은 세션 확인과 공개 라우트 렌더링 뒤에 시작했다. 공개 API의 Revision 기반 304는 API 비용을 줄이지만 늦게 시작되는 첫 조회 자체를 앞당기지 않는다.

| 실험군 | 초기 문서 및 데이터 로드 | 소유자 |
| --- | --- | --- |
| A · 기존 CSR | 빈 React root → AppShell과 세션 확인 → 공개 Concept 요청 → 본문 | 인증 확인 → 기존 개인 상세 |
| B · 공개 선조회 CSR | 빈 React root → 공개 Concept과 세션을 병렬 요청 → 본문 | 세션 응답 후 기존 개인 상세. 인증이 먼저 끝났으면 공개 조회 비용만 추가될 수 있음 |
| C · 요청 시 SSR | 고정된 공개 REST 원본 → 같은 Reader를 서버 렌더 → HTML·공개 스냅샷 → hydration과 세션 확인 | 첫 HTML은 공개 Reader. 세션 확인 후 기존 개인 상세 |

A/B/C는 같은 Pilot client build와 Concept 경로를 사용한다. B와 C의 실험 선택은 격리 preview의 `?pilot=prefetch`/`?pilot=ssr`와 fixture ID allowlist가 함께 적용될 때만 유효하다. 정규 build와 Vercel rewrite는 기존 CSR 경로를 사용한다. 실제 콘텐츠는 Java의 값 전달·원시/참조 값, Network의 DNS 반복 조회 세 건이다. 기존 PublicConceptPage, MarkdownContent, 목차, Java 단계 도식, DNS SVG를 사용한다.

## 구현과 경계

- `createAppRouter`는 SSR에서 URL마다 memory history를 쓰고 별도의 Router와 QueryClient를 만든다. 서버 QueryClient는 공개 스냅샷만 넣으며 자동 조회를 비활성화한다. 서버는 명시적인 IPv4 loopback origin의 `/api/public/concepts/{id}`만 호출한다. 수신한 Cookie와 Authorization을 전달하지 않고 redirect를 따라가지 않는다. 제한된 시간·응답 크기와 JSON schema를 적용한다.
- Phase 3의 published·active 검사와 DB 스냅샷은 Spring이 소유한다. Pilot은 HTML을 요청마다 새로 생성한다. 공개 JSON ETag는 검증용 응답 헤더로만 관찰하고, 공개 JSON 304를 재사용할 저장 본문이나 HTML ETag를 생성하지 않는다. HTML은 `no-store`다. 원본 404는 Pilot 404, 원본 오류는 502, 원본 시간 초과는 504이며 일시 장애 화면에서 CSR 경로를 열 수 있다.
- 서버와 브라우저가 같은 Reader 트리로 시작한다. TOC와 테마 선택 상태는 DOM이 생긴 뒤 적용한다. React의 `onAllReady`에서 HTML을 모아 보내므로 SVG와 결정적인 도식의 첫 프레임도 문서에 포함된다. 브라우저는 직렬화된 공개 스냅샷을 동일 query key에 넣는다. Pilot 초기 공개 쿼리의 5초 staleTime은 즉시 중복 요청을 방지한다. 열린 화면의 이후 변경은 기존 Query 재검증에 의존한다.
- 데이터 script는 inert JSON이며 `<`, U+2028·U+2029를 escape한다. 서버에서 명시적으로 선택한 공개 필드만 노출하며 중첩 필드도 검증한다. Preview CSP는 같은 origin의 JS와 기존 테마 스크립트의 해시를 허용한다. 이미 확인된 세션이 있더라도 브라우저 첫 hydration이 끝날 때까지 공개 초기 상태를 사용한다. 소유자 전환은 기존 AuthProvider와 HTTP 경계를 거친다.
- Vite preview는 Pilot 두 모드의 Concept document만 가로챈다. API, OAuth, static assets, build-info.json, 정규 라우트는 기존 프록시/정적 fallback을 사용한다. 별도의 Pilot 서비스 워커는 Concept navigation을 네트워크로 보낸다. 이전에 같은 origin에 설치된 서비스 워커는 업데이트 전까지 CSR shell을 반환할 수 있어 production origin의 인플레이스 전환 비용이 생긴다. 실제 Pilot은 격리 loopback origin에서만 실행한다.

## 프레임워크 대안

| 대안 | 이번 판정의 근거 |
| --- | --- |
| Vite 6.3.5 + Router 1.132.0 manual SSR | 설치된 Router의 memory history, preload/load, React 19 렌더러를 사용했다. 한 경로만 비교하고 앱과 배포를 공유할 수 있다. HTML 조립·스크립트 CSP·hydration·SW 전환을 직접 검증해야 한다. |
| TanStack Start 1.132.0 selective SSR | Router 버전은 일치하지만 공개 패키지의 peer Vite가 `>=7.0.0`이라 현재 6.3.5와 호환되지 않는다. Start의 서버 lifecycle·라우트 선택·dehydration·배포 어댑터는 운영 적용 시 장점이지만 그 변경은 이번 비교에 들어가지 않았다. 최신 문서의 API를 기존 Router에 가정하지 않았다. |
| SSG | 정적 파일이라 요청별 렌더 비용은 줄지만 빌드 중 Revision 일치, 게시 철회와 재배포, 오래된 SW에 남는 본문을 해결해야 한다. 증가하는 콘텐츠의 빌드 비용과 원본 DB 트래픽은 미측정이다. |
| ISR 및 positive TTL | Phase 3 Preview에서 철회 후 stale 200과 304를 관측했다. 갱신 실패와 전파 조건을 해결해야 한다. 이번 Pilot은 no-store 상태에서만 비교한다. |

[TanStack Router SSR](https://tanstack.com/router/latest/docs/how-to/setup-ssr) · [TanStack Start 선택적 SSR](https://tanstack.com/start/latest/docs/framework/react/guide/selective-ssr) · [Vite SSR](https://vite.dev/guide/ssr.html) · [Start 1.132.0 패키지 메타데이터](https://registry.npmjs.org/@tanstack/react-start/1.132.0)

## 재현

1. 측정 SHA를 체크아웃하고 PostgreSQL 16.4 Testcontainers를 실행할 수 있도록 Docker를 켠다. Java 25, Node 22.17.1과 Chrome 또는 CI Chromium을 사용한다.
2. `frontend`에서 `npm ci`, `npm install --no-save --ignore-scripts playwright@1.65.1`을 실행한다. CI Chromium은 `npx playwright install chromium`으로 설치한다.
3. `VERCEL_GIT_COMMIT_SHA=<full SHA>`를 설정한 상태로 `npm run build:hybrid-pilot`을 실행한다. 이전 SW 대조 build는 `node node_modules/vite/bin/vite.js build --outDir dist/hybrid-baseline`으로 만든다. 두 build-info의 SHA를 검사한다.
4. `backend`에서 `CSFORGE_HYBRID_AUDIT=1`, `CSFORGE_BUILD_SHA=<full SHA>`를 설정하고 `./gradlew test --tests '*HybridReaderPilotAuditTest'`를 실행한다. Windows에서는 `.\gradlew.bat`를 사용한다. Spring의 Cloud 프로필, V22, canonical bootstrap과 테스트 전용 JDBC 세션이 격리 컨테이너에서 실행된다. 세션 확인에 30/850ms를 추가하며 일부 실행은 공개 원본에 120ms를 추가한다.
5. 결과는 `backend/build/reports/hybrid-reader`의 JSONL에 기록된다. 같은 실행의 CPU는 Node 프로세스의 렌더 구간, RSS는 Node 프로세스 전체다. hydration 표시는 React commit 지표이며 모든 도식의 반응 완료나 INP를 뜻하지 않는다. 상호작용 측정은 커리큘럼 버튼의 Playwright 클릭부터 DOM 갱신까지다.

브라우저에서 수동 비교하려면 `CSFORGE_HYBRID_ORIGIN=http://127.0.0.1:<포트>`와 `CSFORGE_HYBRID_CONCEPT_IDS=<id>,<id>`를 설정하고 `frontend`에서 `node node_modules/vite/bin/vite.js preview --mode hybrid-pilot --outDir dist/hybrid-client --host 127.0.0.1`을 실행한다. 격리된 Spring에서 게시된 ID의 `/concepts/<id>`에 각각 일반 URL, `?pilot=prefetch`, `?pilot=ssr`로 접근한다.

## 운영 V22 확인

`5d69f141`의 main 파이프라인은 Cloud Run 배포와 readiness를 통과했다. 별도의 소량 운영 확인에서 readiness의 DB와 앱이 UP이고 공개 Concept 348이 200 및 `W/"public-concept-json-v1-348-…-0"`을 반환했다. 운영 쓰기나 부하를 가하지 않았다. 제한 역할 startup, 이력/운영 변경, trigger lock·WAL과 조건부 요청 중 실제 early 304 비율은 후속 검증이다. [Cloud Run 배포·readiness 로그](https://github.com/guseoh/csforge/actions/runs/47640876664/job/146056473675)

## 실측 결과와 채택 판정

측정 소스는 `a9b0a3339442a5819e51428552a0c959fd1747b1`이다. Windows 데스크톱 Chrome 158.0.8127.108, PostgreSQL 16.4 Testcontainers와 실제 Spring Cloud 프로필을 사용했다. 1280×900 및 1440×900, 세션 지연 30/850ms, 익명/소유자, cold/warm을 교차해 240개를 기록했다. 별도 Concept의 원본 지연 120ms 조건 30개, Pilot 서비스 워커를 허용한 조건 10개를 더했다. 각 비교 조건은 5회씩 순서를 회전시켰다. 아래 표는 Java Concept 347, 1440×900, 브라우저 cold 또는 warm reload, 서비스 워커 off다. 시간은 ms 중앙값이며 대괄호는 LCP의 표본 최솟값–최댓값이다. [브라우저 원본 280건](./evidence/hybrid-rendering-phase-4/browser.jsonl) · [원본 SQL 원본](./evidence/hybrid-rendering-phase-4/origin-sql.jsonl)

| 익명 조건 | 군 | TTFB | FCP | LCP [범위] | hydration commit | HTML B |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 30ms 세션 · cold | A | 3.9 | 152 | 604 [556–624] | — | 928 |
| 30ms 세션 · cold | B | 1.6 | 152 | 504 [492–512] | — | 1,015 |
| 30ms 세션 · cold | C | 35.4 | 184 | 184 [180–272] | 245 | 27,943 |
| 850ms 세션 · cold | A | 3.5 | 140 | 1,368 [1,356–1,476] | — | 928 |
| 850ms 세션 · cold | B | 2.3 | 196 | 528 [492–616] | — | 1,015 |
| 850ms 세션 · cold | C | 49.5 | 244 | 244 [204–400] | 272 | 27,943 |
| 850ms 세션 · warm | A | 4.4 | 60 | 1,276 [1,224–1,388] | — | 928 |
| 850ms 세션 · warm | B | 2.6 | 104 | 436 [376–488] | — | 1,015 |
| 850ms 세션 · warm | C | 38.2 | 104 | 104 [76–212] | 143 | 27,943 |

익명 cold JS 전송 본문은 A 282,368B, B/C 283,183B였다. warm에서는 세 군 모두 JS 전송 본문 중앙값이 0B였다. 850ms cold의 표에서 CLS 중앙값은 모두 0이었다. 커리큘럼 버튼의 클릭→DOM 갱신 중앙값은 각각 48/61/64ms였다. 공개 조회는 세 군 모두 원본을 한 번 호출했고, 인증 확인은 한 번이었다. warm에서는 A/B 브라우저의 공개 재검증이 304, C는 매 요청 공개 JSON 200을 받아 6,223B를 읽었다. 별도의 Hibernate 표본에서 공개 200은 6 SQL, 익명 early 304는 1 SQL, 세션 동반 late 304는 6 SQL, 개인 상세는 7 SQL이었다. Spring Session JDBC와 trigger 내부 쿼리는 이 Hibernate 계수에 포함되지 않는다.

1440×900 소유자 cold에서 개인 제목이 표시된 시각은 세션 30ms일 때 A/B/C 각각 512/474/680ms, 세션 850ms일 때 1,382/1,323/1,469ms였다. 두 조건 모두 A의 owner flow는 세션·상세·이해도·view 기록 4회였고 B/C는 공개 상세 1회가 더 발생했다. 850ms에서 C의 owner LCP는 240ms였지만 개인 제목은 1,469ms에 표시됐다. 공개에서 개인으로 넘어가는 속도는 LCP와 별도로 판단해야 한다. 해당 조건의 CLS 중앙값은 0이었으며, 이 값이 화면 교체의 시각적 체감을 모두 설명하지는 않는다.

Concept 348에 원본 120ms 지연을 더한 익명 cold에서 A/B/C LCP는 각각 1,484/516/324ms, TTFB는 3.4/1.9/163.6ms였다. 새 Pilot SW를 허용한 SSR warm 표본의 LCP 중앙값은 108ms였다. SSR 100개 표본의 렌더 벽시계 중앙값은 13.42ms (8.19–29.64ms), 프로세스 CPU 중앙값은 47ms, RSS 중앙값은 140.7MiB였다. RSS에는 시험 HTTP relay와 Playwright를 제어하는 Node 프로세스 상태가 포함되며 청구 비용이나 요청당 메모리 증분으로 해석할 수 없다.

### 실패 시도와 검증 범위

- 첫 no-JS 검증에서 Java의 DOM 기반 단계 도식을 SVG로 간주했다. 각 fixture의 실제 도식 구조를 점검하고 별도 DNS Concept에서 SVG가 문서 안에 있는지 검증했다.
- Router 1.132의 스크롤 복원 inline script를 CSP가 차단한 뒤 React가 hydration을 다시 수행하는 오류가 발생했다. Pilot의 서버 스크롤 복원 스크립트를 제외하고 기존 브라우저 복원은 유지했다. Windows에서는 HTML 파싱 시 CRLF가 LF로 정규화되므로 테마 스크립트 해시 계산에 같은 정규화를 적용했다. 최종 280개 브라우저 표본에서 hydration/CSP 오류와 인증 전 개인 요청이 없었다.
- 280개 표본을 수집한 다음 레거시 SW 업데이트 테스트에서 `registration.waiting`을 별도 단계에서 읽는 동안 상태가 전환됐다. 완료된 표본을 보존하고 활성화 대상을 같은 브라우저 연산에서 확인하도록 수정했다. 브라우저 smoke 재실행은 측정 본문 빌드를 그대로 사용했다.
- 브라우저 smoke에서 첫 서버 렌더의 벽시계 시간은 72.85ms였다. 이는 실행 중인 로컬 Node 프로세스가 처음 Reader를 렌더한 값이며 서버리스 cold start는 미검증이다. 예전 서비스 워커가 SSR URL에 CSR shell을 제공하는 상황, 새 워커의 네트워크 통과, 기존 단계 도식의 조작, 링크·뒤로가기, 미확인 세션 쿠키와 503 후 세션 재시도, 실제 CSRF 로그아웃을 확인했다. [브라우저 회귀 원본](./evidence/hybrid-rendering-phase-4/browser-qa.jsonl)
- 같은 Vite Preview의 URL을 유지한 채 실제 PostgreSQL에서 제목을 수정하고 게시를 철회했다. 최초 200, 새 제목과 증가한 원본 Revision의 200, 철회 직후 404를 확인했다. Java 테스트 클라이언트에서 Vite로 가는 h2c 협상이 지연돼 HTTP/1.1을 명시한 뒤 해당 검증이 통과했다. [콘텐츠 변경 원본](./evidence/hybrid-rendering-phase-4/revision.jsonl)
- Vercel Preview에서는 정규 배포의 build-info SHA와 `?pilot=ssr` 직접 접근의 빈 CSR root를 확인했다. 연결된 실제 Spring 기반 SSR은 격리 Vite Preview에서만 검증했다. Vercel 서버리스 SSR, Google OAuth 사용자 로그인과 실제 LOCAL 브라우저 end-to-end는 별도 실험 범위로 남긴다. [배포 확인 원본](./evidence/hybrid-rendering-phase-4/deployment-smoke.jsonl)

### ADR · 운영 SSR 보류

기본 운영은 A를 유지한다. B는 느린 인증 조건의 공개 LCP 개선 중 큰 부분을 정적 배포 안에서 얻어 다음 후보로 남긴다. 다만 이미 로그인한 탐색에서는 공개 원본 요청이 한 번 더 발생한다. C는 익명 본문을 가장 먼저 표시했고 JavaScript가 꺼져 있어도 내용을 읽을 수 있었다. HTML 바이트와 렌더 hop 비용이 늘고 warm 브라우저의 304를 활용하지 못하며 소유자의 개인 화면 도착도 늦었다. 여기에 hydration과 서비스 워커 전환의 운영 비용이 추가돼 이번에는 채택하지 않는다. 실제 배포의 SEO 효과, CDN·Edge의 청구와 cold-start 비용, 필드 INP와 실제 사용자 지연 분포는 미측정이다.

### 후속 Phase

- **Phase 5**는 renderer·원본 장애 시 기존 CSR 진입, 배포 자산 버전 불일치, PWA 업데이트 지연과 이전 서비스 워커가 남은 클라이언트, 동시 철회 중 열려 있는 화면의 복구를 검증한다.
- **Phase 6**은 실제 사용자 인증 지연과 공개/소유자 비율, 기기·네트워크별 B/C 효과, 요청당 Node 자원·전송 비용, 기존 Phase 3의 early 304 비율과 제한 역할·잠금·WAL·Import 배치 비용을 검증한다. 공개 stable URL의 공유 TTL 검토에는 별도의 즉시 철회 조건이 필요하다.
