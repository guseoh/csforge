# Phase 3 — 공개 콘텐츠 Revision과 읽기 정합성

[Issue #362](https://github.com/guseoh/csforge/issues/362) · [Phase 2](./public-http-cache-phase-2.md) · [설계 분석 CSK-0001](https://github.com/guseoh/cs/blob/main/Wiki/knowledge/CSK-0001.md)

## 문제와 공개 응답 의존성

Phase 2의 Shallow ETag는 쿼리와 JSON 변환을 끝낸 뒤 조건을 비교했다. 304의 전송 본문은 사라졌지만 Concept 상세는 매번 Hibernate SQL 5회와 JSON 변환 1회를 수행했다. 버전을 먼저 조회해도 READ COMMITTED에서 다음 SQL이 다른 커밋을 보게 되면 ETag와 본문이 어긋날 수 있다.

| 공개 GET | Revision이 추적하는 canonical 데이터 | 응답 검증 |
| --- | --- | --- |
| `/api/public/learning-areas` | 활성 LearningArea의 식별자·메타데이터·순서, 활성 Topic과 게시 Concept 수 | 기존 Shallow ETag |
| `/api/public/learning-areas/{slug}` | 활성 영역과 Topic의 메타데이터·순서, 게시 Concept의 전체 및 레벨별 수 | 기존 Shallow ETag |
| `/api/public/concepts/{id}` | 게시 Concept의 본문·메타데이터, 활성 Topic/영역의 경로와 상태, Reference와 ConceptReference, 이전·다음·관련 게시 Concept의 순서·레벨·제목 | Revision ETag |

Query string이 있는 요청, 검색·목록·outline과 개인 API는 Revision ETag의 적용 범위 밖이다. Topic의 content key와 레코드 수정 시각은 위 세 표현의 의존성에 포함되지 않는다.

## 쓰기 경계 감사

| 경로 | DB 커밋과 Revision |
| --- | --- |
| Flyway V2·V6 영역 seed, V22 설치 | 기존 DB와 새 DB 모두 현재 카탈로그에서 UUID를 생성하고 Revision 0으로 시작한다. V22는 canonical 행과 개인 데이터를 그대로 둔다. 이후 영역 DML과 새 seed도 트리거 경계를 거친다. |
| 수동 Preview·Apply | Preview는 읽기다. Apply는 기존 ImportGuard와 preview digest 검증 뒤 Topic·Concept·Reference·연결을 변경한다. PostgreSQL 트리거가 Hibernate flush 시 같은 트랜잭션에서 Revision을 갱신한다. 오류·롤백에는 Revision도 롤백된다. |
| ContentSyncService | 기존 guard를 획득한 외부 트랜잭션에서 여러 Apply와 checkpoint 갱신을 수행한다. 보이는 Revision은 마지막 커밋 전까지 기존 값이다. |
| CanonicalBootstrapService | 배치별로 Apply가 독립 커밋된다. 부분 실패에는 이미 완료한 배치의 콘텐츠와 Revision이 남는다. 재실행에서 UNCHANGED 배치는 추가 증가 없이 건너뛴다. |
| QuestionContentSyncService·QuestionReconciliationService·수동 Question-only | Question, 보기·정답·루브릭, Question–Concept 연결 및 Sync checkpoint를 다룬다. 공개 GET 세 경로는 이 테이블을 읽지 않는다. |
| 학습 진도·노트·북마크·Quiz | 개인 테이블에 쓰며 Revision에 영향이 없다. ImportGuard, 이력 보호, CSRF와 인증 정책은 기존 경로를 따른다. |
| 관리자 SQL 및 후속 Flyway DML | 감시 테이블의 INSERT·DELETE·관련 값이 달라진 UPDATE, TRUNCATE가 Revision을 갱신한다. 복구나 트리거를 우회하는 작업은 아래 운영 계약을 따른다. |

Revision은 UUID generation과 증가하는 bigint의 조합이다. 같은 generation에서는 커밋한 Revision이 단조 증가한다. 번호 차이는 변경 건수나 배포 번호로 해석하지 않는다. 동일 행 값과 수정 시각만 바뀌는 UPDATE는 증가시키지 않는다. 미게시 Topic·Concept 또는 아직 연결되지 않은 Reference가 바뀌어도 보수적으로 증가할 수 있다.

트리거 함수는 고정된 검색 경로에서 스키마를 명시한 singleton만 갱신한다. 함수의 PUBLIC EXECUTE를 회수했고 Content Sync 역할에는 Revision 테이블 수정 권한을 주지 않았다. 설치된 트리거는 제한 역할의 canonical DML과 함께 실행된다. 일반 import는 기존 DB guard로 직렬화된다. 운영에서 여러 관리자가 직접 canonical DML을 실행해야 하는 경우 같은 쓰기 경계를 사용하고 교착으로 롤백된 작업은 전체 트랜잭션 단위로 재시도한다. 행 단위 증가의 쓰기 비용과 singleton 잠금 경합은 운영 부하에서 측정하지 않았다. PostgreSQL 트리거의 권한 설정은 [CREATE FUNCTION](https://www.postgresql.org/docs/16/sql-createfunction.html)과 [CREATE TRIGGER](https://www.postgresql.org/docs/16/sql-createtrigger.html)를 따른다.

## 변경된 읽기 흐름

1. Security 체인과 MVC가 경로 및 JSON Accept를 처리한다. 정확한 GET allowlist의 Concept만 Snapshot 조회를 선택한다.
2. 읽기 전용 PostgreSQL REPEATABLE READ에서 게시 Concept, 활성 Topic·영역과 Revision을 좁은 SQL 한 번으로 읽는다. 별도 읽기 트랜잭션을 열어서 호출자의 READ COMMITTED에 참여하지 않는다.
3. API가 리소스 ID, 공개 JSON 표현 버전, DB generation과 Revision을 weak ETag에 넣는다. 존재하고 협상 가능한 리소스에서 조건이 일치하면 세션 갱신 가능성이 없는 요청은 본문 쿼리와 변환을 건너뛴다. 약한 비교·태그 목록은 Spring이 처리하고 Spring 7.0.8에서 안전한 메서드의 wildcard가 일치하지 않는 부분은 Spring ETag parser로 보완한다.
4. 태그가 다르면 같은 스냅샷에서 본문·참고 자료·탐색 정보를 조회한다. MVC가 불변 응답 DTO를 직렬화한다. 요청에 세션 ID 또는 Authorization이 있으면 정상 조회 후 최종 쿠키 검사를 거쳐 늦게 304를 판단한다.
5. 외부 필터가 세션 처리 이후 ETag와 `Vary: Accept` 및 재검증 정책을 기록한다. Set-Cookie가 있는 응답은 no-store다. 방어 테스트에서는 이미 본문 생성을 생략한 뒤 쿠키가 추가되는 경우 재시도 가능한 503으로 처리했다. 미게시·부재는 404, 협상 실패는 406이며 공용 태그를 발행하지 않는다.

롤링 배포에서 기존 Shallow 태그와 Revision 태그는 형식이 달라 조건이 일치하지 않는다. 공개 JSON의 의미나 스키마가 바뀌면 배포 전 표현 버전을 올린다. DB를 복원하거나 복제본을 쓰기 원본으로 전환할 때, 또는 트리거를 비활성화한 일괄 적재 후에는 트래픽을 열기 전에 같은 DB에서 `UPDATE public.public_content_revision SET generation = gen_random_uuid() WHERE id = 1`을 실행한다. 운영 절차에서 singleton 삭제나 Revision 역행을 허용하지 않는다. 상세 조회의 일관성은 [PostgreSQL Snapshot 규칙](https://www.postgresql.org/docs/16/transaction-iso.html)과 [Spring 트랜잭션 전파](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html)에 의존한다.

## 소유자 읽기와 게시 철회

Import·Bootstrap 완료 후 TanStack Query의 개인 영역·Concept 상세·이해도와 공개 Reader 쿼리를 무효화한다. 개인 상세는 브라우저 HTTP 캐시를 건너뛰고 별도의 `/api/concepts/{id}`를 요청한다. 이 응답에는 서버가 no-store를 적용하고 Vercel rewrite는 별도 공용 캐싱 opt-in을 사용하지 않는다. 실제 PostgreSQL/HTTP 테스트에서 Import 직후 이 경로로 변경된 본문을 읽었다.

일반 수정에 허용할 지연 시간과 오공개·철회의 요구사항은 따로 판단한다. 운영 공개 GET은 `public, max-age=0, must-revalidate`를 사용한다. 커밋 전에 시작한 스냅샷은 그 트랜잭션에 해당하는 본문을 보낼 수 있다. 커밋 이후의 새 원본 요청은 이전 태그가 있어도 철회된 리소스에 404를 반환한다. 이미 수신한 응답을 회수할 수 없으며 stable URL의 fresh CDN HIT는 원본의 최신 404를 가릴 수 있다.

격리 실험은 Vercel Preview 두 개에서 합성 원본과 외부 rewrite로 실행했다. 원본 fixture는 8초 뒤 게시를 철회하고 rewrite fixture는 별도의 CDN TTL 20초를 사용한다. 하나의 rewrite URL에서 5회 요청과 원본 2회 호출을 관측했다. 첫 요청은 MISS·200, 이후는 HIT·200이었다. 철회 후 원본 직접 GET은 404였지만 fresh 엣지는 HIT·200과 HIT·304를 전송했다. 23초 시점의 요청은 MISS·404였다. 최초와 만료 후의 origin call ID는 다르며 fresh 200은 최초 ID를 재사용했다. [실험 원본](./evidence/http-cache-phase-3/vercel-withdrawal.jsonl)

별도 키에서 같은 조건을 재현하고 Vercel API의 `target: preview`로 합성 fixture의 `Vercel-Cache-Tag` 하나를 soft invalidate했다. 직전 edge는 HIT·200, API 완료 뒤의 두 요청은 STALE·200이었다. 두 요청 모두 최초 origin call ID를 재사용했다. 이후 TTL 경과 시점에는 MISS·404를 확인했다. 이 관측으로 백그라운드 원본 호출의 정확한 횟수와 태그 전파 시간은 계산할 수 없다. [Preview 태그 실험 원본](./evidence/http-cache-phase-3/vercel-preview-invalidation.jsonl)

Soft invalidate는 stale 응답을 보내면서 백그라운드 갱신을 시작하고, hard purge는 엔트리를 제거해 다음 읽기가 원본을 기다리게 한다. `Vercel-Cache-Tag`는 제거 범위를 지정하지만 DB·CDN 사이의 원자성을 제공하지 않는다. 로컬 모델에서 리전별 전파 지연, stale 갱신 실패, 요청 타임아웃과 응답 유실, 중복 재시도, purge 뒤 늦게 도착한 이전 응답의 재캐싱을 재현했다. Revision 하한을 검증하는 캐시를 가정하면 역순 응답을 거부할 수 있지만 외부 Vercel rewrite가 그 정책을 제공하는지는 확인되지 않았다. [Vercel cache 명령 범위](https://vercel.com/docs/cli/cache) · [외부 원본 캐시 태그](https://vercel.com/kb/guide/how-to-manage-cache-tags-for-external-origins) · [모델 결과](./evidence/http-cache-phase-3/cache-model.jsonl)

실제 PostgreSQL/Spring 실험은 로컬 격리 원본에서 실행했다. 기존 배포 파이프라인에는 이 PR의 Spring을 위한 격리 Cloud Run 원본이 없어 Preview에서 실제 Spring rewrite는 검증하지 못했다. 사용 가능한 Vercel 커넥터는 Preview 태그 soft invalidate를 지원한다. Preview로 범위를 제한할 수 있는 hard purge 실행 권한은 확인하지 못했다. 실제 hard purge, 다중 PoP 전파·중복·실패 복구는 미검증이다.

## Origin 실측

Windows, Java 25, PostgreSQL 16.4 Testcontainers, Cloud 프로필의 실제 Tomcat과 loopback HTTP를 사용했다. 두 실행 모두 같은 repo canonical bootstrap fixture의 Java Concept 348과 동일한 JSON Accept 및 identity encoding을 사용했다. 각 경로·조건별 워밍업 5회 뒤 표본 5회 중앙값을 비교했다. origin마다 기록한 31개 표본은 모두 직접 원본에 도달했다. 브라우저 재사용 효과, 운영 네트워크, CDN의 원본 부하 감소량은 표에 포함하지 않았다.

- Shallow 기준선 `94aa65f5246882e6c6eef91256e06330f6a2b962`. 동일 측정 테스트 파일만 옮겼다. [31개 원본 표본](./evidence/http-cache-phase-3/origin-shallow.jsonl)
- Revision 구현 `f7668d39dac4b0bcc583738ec81172f450891da5`. 이후 변경은 frontend 무효화·검증과 문서·fixture다. [31개 원본 표본](./evidence/http-cache-phase-3/origin-revision.jsonl)

| 경로 / 응답 | Hibernate SQL | JSON write 횟수 | JSON write ms | 응답 본문 B | 전체 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 영역 목록 200 | 1 → 1 | 1 → 1 | 0.240 → 0.225 | 2,687 → 2,687 | 8.17 → 7.10 |
| 영역 목록 304 | 1 → 1 | 1 → 1 | 0.235 → 0.237 | 0 → 0 | 9.26 → 7.53 |
| Java 영역 200 | 2 → 2 | 1 → 1 | 0.215 → 0.236 | 4,499 → 4,499 | 9.17 → 8.10 |
| Java 영역 304 | 2 → 2 | 1 → 1 | 0.242 → 0.252 | 0 → 0 | 8.30 → 8.96 |
| Concept 200 | 5 → 6 | 1 → 1 | 0.217 → 0.240 | 6,563 → 6,563 | 13.35 → 16.28 |
| Concept 304 | 5 → 1 | 1 → 0 | 0.237 → 0 | 0 → 0 | 13.75 → 7.59 |

SQL은 Hibernate prepared statement 수다. 표본은 익명 요청이며 Spring Session JDBC와 PostgreSQL의 내부 trigger statement는 계수하지 않았다. JSON write는 Jackson HTTP converter의 `writeInternal` 벽시계 시간으로 출력 스트림 쓰기를 포함한다. HTTP 바이트는 헤더를 제외한다. 프로세스·실행 간 편차가 있어 지연 수치는 이 표본의 관측값이다.

다른 영역인 Spring의 설명만 바꾼 단일 표본에서는 Concept 응답 바이트가 그대로였지만 Shallow는 기존 태그로 304(5 SQL, 0 B), Revision은 200(6 SQL, 6,563 B)을 반환했다. 즉 전역 Revision은 안전한 보수적 miss를 발생시킨다. 기존 5 SQL 조건부 비용 대비 요청당 평균 SQL이 감소하는 분기점은 Concept에서 실제 early 304 비율이 20%를 넘을 때다 (`6 × (1−p) + 1 × p < 5`). 운영에서는 조건부 비중과 세션 fallback 비중을 측정해야 한다.

## 실험 재현과 설계 대안

- Git에서 위 두 SHA를 각각 체크아웃한다. 기준선의 `backend/src/test/java/com/guseoh/csforge/performance/PublicHttpCacheAuditTest.java`에 Revision SHA의 동일 테스트 파일을 복사한다. 각 체크아웃의 `backend`에서 `CSFORGE_HTTP_CACHE_PROBE=1`, `CSFORGE_BUILD_SHA=<full SHA>`를 설정한 뒤 `./gradlew test --tests '*PublicHttpCacheAuditTest'`를 실행한다. 출력은 `backend/build/reports/http-cache-origin.jsonl`에 생긴다. PowerShell에서는 `$env:CSFORGE_HTTP_CACHE_PROBE = '1'`, `$env:CSFORGE_BUILD_SHA = git rev-parse HEAD`, `.\gradlew.bat test --tests '*PublicHttpCacheAuditTest'`를 사용한다.
- [Preview fixture](./fixtures/vercel-phase3)에서 `package.json`, `build.mjs`, `api/withdrawal-fixture.js`를 origin Preview로 빌드한다. 별도 rewrite Preview에는 `rewrite.vercel.json`의 `ORIGIN_PREVIEW_HOST`를 이 origin 호스트로 치환해 `vercel.json`으로 넣고 API 함수는 넣지 않는다. 각각 `npm run build`와 `dist`를 사용한다. 실험 ID는 origin `dpl_8ujJ5WLmp2rTWUzJZns2wqafcDfK`, rewrite `dpl_F2dv2wWPY1HtXHx4VkFkuvX1bvbG`다. `node docs/performance/fixtures/vercel-phase3/probe.mjs <origin-host> <rewrite-host>`로 새 키의 JSONL을 기록한다.
- `node docs/performance/fixtures/vercel-phase3/cache-consistency-model.mjs`로 두 리전의 타임아웃·재시도·늦은 응답의 일관성 모델을 재현한다. 이 스크립트는 네트워크나 운영 환경에 연결하지 않는다.
- Preview 태그 실험은 동일 probe에 두 호스트 뒤 `before-invalidation`을 붙여 실행한다. 최종 HIT·200이 나온 직후 같은 프로젝트의 Vercel Invalidate by Tag API에 `{"target":"preview","tags":["csforge-phase3-synthetic-withdrawal"]}`를 보낸다. 즉시 같은 두 호스트 뒤에 `after-invalidation <run> <withdrawAt>`을 붙여 두 번 읽고 TTL 경과 뒤 재실행한다.
- 변경 digest를 Apply 서비스에서만 증가시키는 대안은 배치당 쓰기가 적다. 관리자 DML과 새 데이터 migration이 적용 경로를 우회할 수 있어 현재는 DB 트리거를 사용한다. 최초 invoker 함수는 운영 Sync 역할에 singleton 권한이 없다는 제약을 발견해 고정 검색 경로의 제한된 definer로 바꿨다. 권한 제한 역할의 통합 테스트가 이 경계를 검증한다.
- 리소스별 버전은 false miss를 줄이지만 Reference 공유, 이전·다음, Topic/영역 상태 전파가 필요하다. 행별 전역 Revision은 이 의존성을 안전하게 포함한다. 반면 1·2 SQL의 목록/영역은 추가 조회 구조를 도입할 이득을 입증하지 못해 Shallow 기준으로 남겼다.
- AFTER_COMMIT은 실패 가능한 외부 작업을 DB 확정 뒤에 시작하는 지점이다. 프로세스 종료와 재시작에 걸친 전달 보장이 필요하면 DB-backed pending invalidation/Outbox와 idempotency가 후보가 된다. 이번 단계는 계약과 실패 모델을 남기며 운영 전송 경로는 도입하지 않았다.
- 로컬 frontend 전체 실행에서 기존 Java G3 다이어그램 렌더 테스트 하나가 5초 제한을 넘었다. `npm test -- --maxWorkers=4`로 전체를 재실행했을 때 테스트가 제한 안에 통과했으며 테스트 타임아웃 값은 유지했다.

## Phase 4에 전달할 계약

캐시 재생성은 커밋된 generation·Revision을 기준으로 하며 snapshot은 태그와 데이터가 같은 시점을 보장해야 한다. 배치와 외부 캐시 사이에 부분 실패가 가능하다. 이후 설계에서는 원본 권한, 재시도와 중복, 이전 응답의 재캐싱 방지, 강한 철회 요구를 독립적으로 검증한다. 운영 positive TTL 검토에는 실제 원본 연결, 격리 purge 실험과 stale 허용 시간, 운영 규모의 비용 측정이 남아 있다.
