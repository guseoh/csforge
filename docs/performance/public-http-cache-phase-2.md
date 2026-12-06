# Phase 2 — 공개 API HTTP 캐시와 Vercel rewrite 실험

[Issue #360](https://github.com/guseoh/csforge/issues/360) · [CSK-0001](https://github.com/guseoh/cs/blob/main/Wiki/knowledge/CSK-0001.md) · [CSF-0008](https://github.com/guseoh/cs/blob/main/Wiki/decisions/CSF-0008.md) · [Phase 0~1 기록](./initial-rendering-phase-0-1.md)

## 문제와 적용 범위

기준선 `d399d166`에서 공개 조회는 호출마다 응답 본문을 반환했다. Spring Security의 기본 응답 헤더가 `no-store`였고, SPA CSRF 핸들러가 공개 GET에서도 쿠키가 없으면 `XSRF-TOKEN`을 즉시 발급했다. 운영 Vercel rewrite의 소량 무인증 표본에서도 세 공개 API 응답은 ETag 없이 `MISS`였고 `XSRF-TOKEN`이 나타났다. 이 표본은 캐시·쿠키 정책 확인용이다. [운영 헤더 표본](./evidence/http-cache-phase-2/vercel-production-baseline.jsonl)

| 정규 GET 성공 응답 | 기본 Cache-Control | 검증자 |
|---|---|---|
| `/api/public/learning-areas` | `public, max-age=0, must-revalidate` | 전체 응답 바이트의 약한 ETag |
| `/api/public/learning-areas/{areaSlug}` | 동일 | 동일 |
| `/api/public/concepts/{conceptId}` | 동일 | 동일 |
| 검색, 목록, outline, query string이 있는 요청, 경로 변형 및 HEAD | 기존 Spring Security 정책 | 이 필터의 ETag 없음 |
| 개인 API, 세션, 쓰기, 오류 | `no-store` | 이 필터의 ETag 없음 |

성공 응답은 `Vary: Accept`를 보낸다. 공개 JSON은 계정·Cookie와 무관한 표현으로 유지한다. Vercel 운영 설정과 프런트엔드 fetch, TanStack Query, PWA의 API 탐색 제외는 기존 경계를 사용한다. 운영 기본 정책의 신선도는 0초다. 60초 TTL은 고정 합성 응답만 사용하는 개별 Preview에서 실험했다.

## 실행 흐름과 책임

- 변경 전 — 브라우저 → Vercel 외부 rewrite 또는 원본 직접 접근 → Spring Session/Security → 공개 컨트롤러·JPA 조회 → 응답 직렬화. 기본 보안 헤더와 토큰 쿠키 발급이 공개 응답에도 적용됐다.
- 변경 후 — [PublicReadCachePaths](../../backend/src/main/java/com/guseoh/csforge/publiccontent/api/PublicReadCachePaths.java)가 정규 GET을 식별한다. [SpaCsrfTokenRequestHandler](../../backend/src/main/java/com/guseoh/csforge/security/config/SpaCsrfTokenRequestHandler.java)는 이때 토큰의 조회를 지연한다. 인증·인가 체인과 unsafe method의 CSRF 검증, 로그인 후 세션 경로의 토큰 발급은 유지된다.
- [PublicReadCacheFilter](../../backend/src/main/java/com/guseoh/csforge/publiccontent/api/PublicReadCacheFilter.java)가 Spring Session보다 바깥에 있어 최종 쿠키 발급 여부를 확인한다. 상태가 200이고 쿠키 없는 JSON일 때 Spring Security의 기본 캐시 헤더를 공개 재검증 정책으로 대체한다. Spring의 `ShallowEtagHeaderFilter`가 직렬화된 전체 표현을 해시하고 `If-None-Match` 비교와 본문 없는 304를 처리한다. 쿠키·오류가 있는 허용 경로 응답은 `no-store`를 유지한다.
- 직렬화한 JSON에 본문, 참고 자료, 이전·다음·관련 개념, 영역·주제 메타데이터가 모두 들어간다. 표현이 바뀌면 검증자도 바뀐다. 게시를 철회한 뒤에는 이전 태그를 보내도 원본이 404를 반환한다.

## 선택과 트레이드오프

| 검토한 대안 | 판단 |
|---|---|
| 직렬화 후 Shallow ETag | 채택했다. 파생 필드를 빠뜨리지 않으며 표준 구현을 재사용한다. 304에서도 조회·직렬화·해시와 버퍼 비용이 든다. 약한 태그는 인코딩이 바뀌는 경로의 GET 재검증에 적합하다. |
| 조회 전 콘텐츠 버전으로 검증 | 참조·탐색·메타데이터까지 갱신되는 버전이 있으면 원본 조회 비용을 줄일 수 있다. Import commit·rollback·게시 철회와 버전 갱신의 정합성을 Phase 3에서 평가한다. |
| 애플리케이션 캐시 | 원본의 DB 조회를 피할 여지는 있으나 요청마다 원본에 도달한다. TTL·메모리·갱신 책임을 추가하므로 이 실험에는 포함하지 않았다. |
| Vercel 공유 TTL | 원본에 전달되는 요청을 줄일 수 있음을 합성 Preview에서 검증했다. 공개 표현 격리와 게시 철회 직후의 신선도 계약을 먼저 확정해야 한다. |
| 전체 CSRF 비활성화 또는 전역 캐시 헤더 변경 | 제외했다. 세션 발급과 쓰기 보호를 보존하기 위해 지정된 읽기 경로에서만 eager 토큰 조회를 생략했다. |

## 재현 절차

### 원본 HTTP와 SQL

[PublicHttpCacheAuditTest](../../backend/src/test/java/com/guseoh/csforge/performance/PublicHttpCacheAuditTest.java)가 격리된 PostgreSQL 16.4에서 canonical pack을 동일한 Import 경로로 준비한다. 기준선 체크아웃에는 이 테스트 파일만 복사한다. Windows에서 각 체크아웃의 `backend` 디렉터리에서 실행한다.

```powershell
$env:CSFORGE_HTTP_CACHE_PROBE = '1'
$env:CSFORGE_BUILD_SHA = git rev-parse HEAD
.\gradlew.bat test --tests '*PublicHttpCacheAuditTest' --console=plain
```

결과는 `backend/build/reports/http-cache-origin.jsonl`에 기록된다. Cloud 프로필의 실제 Tomcat HTTP, 단일 클라이언트, 무인증, `Accept-Encoding: identity`로 세 경로를 한 번 준비한 뒤 두 요청 조건을 번갈아 각 5회 실행한다. 측정치는 클라이언트 경과 시간과 본문 비압축 바이트, Hibernate prepared-statement 차이다. Spring Session JDBC의 SQL은 이 카운터에 포함되지 않는다.

구현 체크아웃에서 기존 QA와 같은 Playwright 1.65.1을 `frontend`에 임시 설치하고, 위 테스트 실행 전 `CSFORGE_HTTP_CACHE_BROWSER_SCRIPT`에 [Chromium 검증 스크립트](../../frontend/scripts/public-cache-browser-qa.mjs)의 절대 경로를 설정하면 브라우저에서 실제 304와 fetch의 200 JSON 결과를 확인할 수 있다.

### Vercel 외부 rewrite

[합성 원본과 proxy 템플릿](./fixtures/vercel-phase2/)으로 독립적인 Vercel Preview 두 개를 만든다. 첫 Preview에는 `package.json`, `build.mjs`, `api/cache-fixture.js`를 넣는다. 두 번째에는 `package.json`, `build.mjs`와 함께 템플릿의 `ORIGIN_PREVIEW_HOST`를 첫 Preview 주소로 채운 `vercel.json`을 넣는다. Vercel REST 배포 요청에서 `target`을 생략해 Preview로 만든다. 운영 alias나 프로젝트 캐시 설정을 변경하지 않는다.

```powershell
node docs/performance/fixtures/vercel-phase2/probe.mjs https://<origin>.vercel.app https://<rewrite>.vercel.app
```

스크립트는 새 query key, 60초 TTL, 62초 대기, 쿠키·Authorization·Accept·query 변형, 304 및 개인 200/401의 응답을 JSONL로 남긴다. 원본은 매 실행에 다른 식별자를 보내고, 자체 Vercel CDN에는 `no-store`, 외부 rewrite에는 전달 가능한 `CDN-Cache-Control: max-age=60`을 보낸다. 이 fixture에는 데이터베이스와 실제 인증 데이터가 없다.

## 실행 결과

### Spring 원본 실측

기준선 `d399d16627f839a14a2d23ea71efea5fd27de21f`와 구현 `8a3f46984dfa7046c09fc3f92ab5a0dd93264f33`의 데이터 60건을 비교했다. 이 표는 조건별 5회 중앙값이다. 기준선에는 태그가 없어 불일치 태그를 보냈다. 구현에서는 같은 응답에서 받은 태그를 보냈다. 각 조건의 5개 요청은 모두 직접 원본에 도달했다. [원본 JSONL](./evidence/http-cache-phase-2/origin.jsonl)

| 경로 | 기준선 200 / 조건부 시간 | 구현 200 / 304 시간 | 조건부 본문 바이트 | Hibernate SQL |
|---|---:|---:|---:|---:|
| 공개 학습 영역 목록 | 10.24 / 10.89ms | 6.20 / 6.15ms | 2,687 → 0 | 1 → 1 |
| 공개 Java 영역 | 11.55 / 11.88ms | 5.83 / 5.88ms | 4,499 → 0 | 2 → 2 |
| 공개 Concept 348 | 20.61 / 16.96ms | 11.57 / 10.84ms | 6,563 → 0 | 5 → 5 |

동일 태그의 304는 전송 본문을 없앴다. 원본 호출과 SQL은 그대로였고, 같은 구현에서 200·304 시간 차이는 작았다. 기준선과 구현의 경과 시간 차이에는 별도 JVM·컨테이너 실행과 스케줄링 편차가 포함된다. 이 표로 인해 발생한 원본 지연 개선량을 추정하지 않는다. Chromium의 네트워크 응답은 200·304였고, Fetch는 두 경우 모두 200과 동일 JSON을 반환했다.

### Vercel 외부 rewrite 실측

다음 값은 합성 응답을 사용하는 Preview의 개별 관측값이다. `Vary: Accept`를 적용한 실험은 Origin `dpl_ErTdxN1sEa8Hac3dky4Pi7ahnfKc`, Rewrite `dpl_7WnSstk7T7kuNAxZXyHdgvhFtqHQ`에서 실행했다. `X-Fixture-Origin-Call`이 바뀌면 원본을 새로 호출한 것이다. Edge가 생성한 304에는 이 헤더가 없을 수 있으므로 상태와 함께 판단했다. [Vary 적용 실행](./evidence/http-cache-phase-2/vercel-rewrite.jsonl) · [Vary 적용 전 실행](./evidence/http-cache-phase-2/vercel-rewrite-before-vary.jsonl)

| 요청 | Vercel·HTTP | 원본 호출 | 본문·시간 |
|---|---|---|---:|
| 공개 캐시 최초 조회 | MISS · 200 | 신규 호출 | 48B · 759ms |
| 동일 조건 반복 | HIT · 200 | 기존 호출 ID 재사용 | 48B · 270ms |
| 같은 공개 URL에 합성 로그인 쿠키 | HIT · 200 | 기존 호출 ID, 동일 공개 표현 | 48B · 242ms |
| 유효한 태그로 fresh 상태에서 요청 | HIT · 304 | Edge 응답 | 0B · 232ms |
| 62초 뒤 별도로 준비한 키에 유효한 태그 | MISS · 304 | 원본의 새 호출 ID | 0B · 500ms |
| 62초 뒤 일반 조회 | MISS · 200 | 원본의 새 호출 ID | 48B · 308ms |
| 만료 뒤 응답 재사용 | HIT · 200 | 만료 시 받은 호출 ID 재사용 | 48B · 34ms |

표에서 같은 기본 URL과 기본 Accept에 해당하는 선별 6건(최초, 반복, 쿠키 포함, fresh 조건부, 만료 일반 조회, 만료 후 반복)은 원본을 2회 호출했다. 같은 URL·Accept의 전체 9건에는 Authorization을 붙인 warm 요청, 기본 키 재조회, `Pragma: no-cache` 요청이 추가된다. 전체는 7 HIT(Edge 304 두 건 포함)와 2 MISS·원본 호출이었다. 별도 Accept와 다른 query string은 각각 MISS였고, 개인 경로는 합성 소유자 200·게스트 401·소유자 200 순으로 모두 새 원본 ID를 반환했다. 개인 응답에는 `private, no-store`가 적용됐다. 비어 있던 다른 공개 키에 Authorization을 보낸 요청은 BYPASS였고 다음 비인증 요청은 같은 원본 ID로 HIT였다. Authorization, Pragma 또는 `BYPASS` 표기만으로 이전 표현의 재사용 여부를 판단할 수 없다는 관측이다.

같은 Preview의 trailing slash, 추가 경로, 인코딩된 슬래시 변형은 404였으며 origin ID와 캐시 상태 헤더가 없었다. [경로 변형 JSONL](./evidence/http-cache-phase-2/vercel-path-variants.jsonl)

Preview fixture에는 DB가 없어 실측 SQL은 로컬 원본 실험에만 해당한다. 향후 실제 CDN HIT가 같은 원본 요청을 피한다면 그 요청의 SQL도 피할 수 있다. 운영의 HIT 비율, 원본 SQL 감소량, 지연 절감률은 실측하지 않았다.

### 회귀, 실패와 남은 검증

- Spring 통합 테스트로 같은 약한 태그와 다른 태그, 빈 304, 참조·본문·주제명·이전/다음·관련 개념 변경과 게시 철회, 인증/비인증 공개 바이트 동일, 쿠키·쿼리·경로 구분과 401·403·404·406의 캐시 경계를 검증했다. 500과 쿠키 발급 응답의 캐시 차단은 필터 테스트에서 검증했다.
- 공개 GET에서 새 토큰 쿠키가 없고, 세션 부트스트랩에서 얻은 쿠키와 헤더를 함께 보내야 로그아웃할 수 있음을 확인했다. Docker의 실제 JDBC 세션에 합성 OIDC 소유자를 준비해 HTTP에서 검증했다. 실제 Google 토큰 교환은 미검증이다.
- 최초 CSRF 검사는 MockMvc 쿠키 객체에 의존했고, 다음 시도는 MockMvc에서 얻은 세션을 실제 HTTP에 그대로 전달했다. CI에서는 MockMvc의 csrf()가 같은 컨텍스트의 CsrfFilter 저장소를 테스트용 HttpSession 저장소로 교체해 실행 순서에 따라 토큰 쿠키가 누락됐다. 쿠키 검사를 MockMvc 설정이 없는 별도 Spring 컨텍스트로 옮겨 실제 JDBC 세션과 HTTP로 검증했다.
- 첫 Preview 스크립트는 모든 응답에 원본 ID가 있다고 가정해 Edge 304에서 중단됐다. 304 자체와 `x-vercel-cache`, 원본 ID가 있는 원본 304를 구별해 재실행했다.
- 로컬 프런트엔드 전체 테스트의 5초짜리 Java 시각화 검사 한 건이 동시 검증 중 타임아웃됐다. 순차 재실행에서 121개 파일·1,119개 테스트가 통과했다.
- 운영에는 60초 TTL, stale 응답, 무효화를 적용하지 않았다. Phase 3에서 게시 철회와 Import 정합성, 실제 rewrite의 운영 적용 경계, Authorization의 관측 결과를 다시 검토한다. 운영에는 소량의 읽기 표본만 수집했다.

[Spring MVC HTTP 캐싱](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-caching.html) · [Vercel 외부 rewrite](https://vercel.com/docs/routing/rewrites#caching-rewrites-to-external-origins) · [Vercel 캐시 기준](https://vercel.com/docs/caching/cdn-cache#cacheable-response-criteria)
