# ADR — CSForge V1 최종 렌더링·데이터·복구 아키텍처

상태: **Proposed / 실측 검토 완료, 최종 CI 및 승인 대기** (2026-12-07). 기준 제품 SHA `2998f6ab742f29ca0f263ae07abbdd07d698b49f`. [Issue #368](https://github.com/guseoh/csforge/issues/368), [PR #369](https://github.com/guseoh/csforge/pull/369), [종합 실측](../final-architecture-phase-6.md). 이 ADR은 제품 기능을 추가하거나 미승인 운영 설정 변경을 승인하지 않는다.

## 배경 및 제약

V1은 local-first/single-user CS 학습 애플리케이션이다. 개인 학습 상태와 퀴즈 응답이 정확히 보존되어야 하며, 공개 학습 콘텐츠는 canonical import의 게시/철회 결과에 맞아야 한다. 초기 화면의 체감 개선을 위해 시작했으나 전체 SSR 또는 다중 사용자 플랫폼을 목표로 하지 않는다. 일상 학습 흐름, 정확성, 유지보수성을 우선한다. Spring Boot 한 애플리케이션과 PostgreSQL을 원본으로 유지하고 유료 신규 인프라를 강제하지 않는다.

## 제안하는 운영 구조

```text
Browser (React/Vite CSR, TanStack Router/Query, PWA)
  |-- immutable hashed assets / HTML entry / build-info
  |   Vercel static deployment (cloud) or local serving
  |-- /api/auth/session --> verified session / local mode
  |-- /api/public/... --> public read + HTTP validator
  |-- /api/... --> owner/local protected read/write
                      |
                 Spring Boot / MVC / application / domain
                      |
                 JPA + PostgreSQL (canonical + personal history)
                      |
                 Import/Sync transaction -> content + revision
```

Cloud는 OAuth2 및 JDBC session과 CSRF 경계를 유지하며 LOCAL은 trusted local mode로 별도 처리한다. 정적 shell은 인증과 병렬로 렌더링하되 최초 미검증 세션으로 개인 데이터를 읽지 않는다. 확인된 cloud 세션의 background recheck 동안 기존 세션을 사용하는 것은 현재 정책이며 서버 권한 검사는 항상 독립적으로 수행한다. 오류/만료 확정 시 private query cache와 generation을 정리한다. PWA의 캐시된 정적 자산은 canonical 콘텐츠 원본이 아니다.

### HTTP와 콘텐츠 정합성

- 정적 fingerprint 자산은 immutable, build-info와 private responses는 no-store, allowlist public GET은 max-age=0/must-revalidate. 공개 응답에 개인 데이터나 Set-Cookie가 섞이면 공유 가능 응답으로 취급하지 않는다. CDN positive TTL/SWR는 운영에 켜지 않는다.
- Concept validator는 representation version, concept ID, generation, revision에 근거한다. REPEATABLE READ의 동일 snapshot에서 존재/게시 여부와 version/body를 판단한다. 익명 early 304는 본문 조회/직렬화를 건너뛸 수 있지만 세션/쿠키 경계에서는 늦은 검증이 필요하다. list/area는 shallow ETag를 유지한다.
- V22의 tracked DML과 revision 증가는 같은 DB transaction에 있다. no-op, question-only 및 personal change가 해당 공개 표현을 바꾸지 않는 범위에서는 invalidation을 피한다. Bootstrap은 batch commit, Sync는 outer transaction. DB rewind/restore 때는 트래픽을 격리하고 generation을 교체해야 하며 readiness만으로 그 절차를 대신할 수 없다. 변경되지 않은 타 Concept도 global revision 때문에 다시 조회될 수 있다.
- positive TTL을 운영에 켜지 않으므로 운영 purge/event bus의 내구성 및 multi-PoP 전파 보장까지 구현할 필요는 없다. 브라우저에 열린 화면 자체의 즉시 철회 전파나 hard purge의 원자성은 보장하지 않는다.

### 실패 대응

조회 timeout/retry는 제한적으로 적용한다(일반 read 12초, 인증 8초, transient read 재시도 최대 2회). 저장/제출의 불확실한 결과를 자동 replay하지 않는다. 서버 commit과 응답 수신은 별개다. 로컬 draft를 유지하며 명시적 retry와 update blocker, worker activation 전후 검사로 새로고침을 보호한다. Lazy chunk 에러는 원인을 보존하고 명시적 recovery 경로를 제공한다. 다른 탭의 activation이 현재 탭의 자동 reload를 발생시키지 않는다. 서로 다른 탭의 동일 레코드 편집 일관성이나 완전한 분산 lock은 제공하지 않는다.

## 측정 근거와 trade-off

| 선택 | 근거 | 비용 및 한계 |
| --- | --- | --- |
| CSR shell/auth 분리 | guest 850ms header 914.5→57ms, auth 2→1, CLS .02083→0 | 전체 LCP는 1238→1220ms, FCP 64→76ms; 화면 표시 지표 구분 |
| HTTP validator | Concept 200/304 body 6563/0B | conditional request도 origin 요청; list/area shallow는 SQL 및 JSON work 유지 |
| Global revision | Concept conditional SQL 5→1, JSON 1→0; full SQL 5→6 | unrelated invalidation, 공통 행 lock 및 WAL 증가 |
| V22 유지 | 200 row batch +1.60ms/+13.2KB WAL 관측, actual 50-change bootstrap n=2/arm | 일상 import 비용의 운영 분포 미확인, 단일 trigger on/off 비교 |
| 기존 PWA/HTTP recovery | Phase 5 실제 2 SHA + HTTP fault 18개 및 격리 DB recovery 성공 | 실제 OAuth/Neon failover, 모든 탭 간 쓰기 원자성 미검증 |

early304가 전체 Concept request의 비율 p일 때 Hibernate SQL 기대값은 6−5p이며 p>0.2에서 Shallow 5 대비 개선된다. p=.0/.1/.2/.5/.8/1.0에서 6/5.5/5/3.5/2/1이다. session 동반 late304는 6 SQL이므로 전체 304 비율과 혼동하지 않는다. 실제 p와 guest/owner traffic mix가 없어 운영 절감량을 주장하지 않는다.

Phase 4 A/B/C의 guest 850ms cold LCP 1368/528/244ms, owner private title 1382/1323/1469ms, HTML 928/1015/27943B. B는 A→C guest LCP 절감 중 약 75%를 확보하지만 owner에 public request를 추가한다. C는 별도 rendering hop, hydration/asset version, SW migration, error/isolation 책임 및 warm 304 미활용의 비용이 있다. 서버리스 cold start, 실제 SEO·INP·청구 비용은 미측정. 서로 다른 실험 환경의 절대 시간을 합산하거나 운영 latency로 환산하지 않는다.

## 채택하지 않은 대안과 재검토 조건

| 대안 | 현재 판단 | 다시 검토할 조건 |
| --- | --- | --- |
| 공개 선조회 CSR | 후속 후보, 미활성화 | 공개 Reader 이용 비율/인증 지연의 실제 관측, owner 추가 원본 호출 대비 본문 도착 개선, 별도 승인 및 재현 |
| SSR / 별도 BFF | 보류 | 공개 LCP/SEO 요구가 실제로 발생하고 CSR 선조회로 부족, SSR end-to-end deadline·concurrency·resource/cost·hydration·SW 회귀 검증 |
| SSG / ISR / 공유 positive TTL | 보류 | 콘텐츠 변경 주기와 빌드 비용 측정, hard withdrawal 정책 및 stale/late refill/실패 전파 경계 검증 |
| Per-concept 또는 영역별 Revision | 보류 | global invalidation이 실제 early304 비율을 낮추거나 singleton lock/Import 비용이 문제임을 계측, 표현 의존성 및 동시성 정확성 검증 |
| Redis | 미도입 | DB/query/index 및 HTTP 최적화 후에도 측정된 반복 조회/부하 병목이 지속, 원본과 무효화/복구 비용을 설명할 수 있음 |
| Kafka / Outbox | 미도입 | DB commit과 외부 비동기 이벤트 사이의 내구성/재시도 요구가 실제 생김, 소비자 멱등성 및 장애 복구 설계 필요 |
| Elasticsearch | 미도입 | 실제 PostgreSQL 검색 latency/품질 요구 미달 및 비용 측정, 색인 재구축/정합성 책임 검증 |
| Microservices / Kubernetes / CQRS | 미도입 | 독립적인 배포·확장·장애 격리/읽기 쓰기 모델 요구와 현재 모놀리스 병목을 측정하고 팀/운영 비용을 정당화할 수 있음 |

## 검증 및 완료 게이트

Phase 0~5 merged; Phase 6 initial browser 80, origin 363, Revision write/lock 66, Reader 80 성공. Daily의 최초 역사적 baseline Quiz result 9 SQL(한도 6)은 실패 증거로 보존했다. [47752290054](https://github.com/guseoh/csforge/actions/runs/47752290054)의 4개 job 성공 및 [daily 26개 비교](./evidence/daily-comparison-47752290054.json)에서 SQL/duplicate shape 증가 0건. 기존 한도 위반 5개 조건(Quiz result history20/100 9>6, Review list history20/100 및 page size50 4>3)은 양쪽 SHA에 동일하다. 기본 strict audit는 유지하고 comparative gate는 누락과 신규 regression을 실패시킨다. Search는 2 SQL이어도 p50 567/542ms, Quiz generation은 23 SQL/duplicate shape 2. 이 기존 부채는 [후속 Issue #370](https://github.com/guseoh/csforge/issues/370)으로 분리하되 별도 사용자 승인 전 제품 변경하지 않는다. 기존 hard budget을 달성했다고 주장하지 않는다. 현재 global revision 유지 판단은 일상 single-user 목적 및 실측된 격리 비용에 한정된다. 운영 p/lock/쓰기 빈도 관측에 따라 재검토한다.

Phase 5 main Cloud Run 배포/Readiness/Vercel 성공은 CI에서 확인했다. 실제 운영 공개 API 직접 smoke, OAuth, Neon 백업 restore/failover, field metrics, traffic mix 및 비용은 미확인이다. 운영 부하/쓰기/설정 변경을 하지 않는다. 최신 #369 전체 CI와 완료 계약 확인 및 사용자 승인으로만 병합/최종 확정하며, 모든 승인 범위 완료 후 시스템 디자인 강의로 전환한다.
