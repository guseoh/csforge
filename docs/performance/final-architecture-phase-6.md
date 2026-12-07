# Phase 6 — 종합 아키텍처 Benchmark 착수

[Issue #368](https://github.com/guseoh/csforge/issues/368). Phase 5는 PR #367, 2998f6ab로 병합되었다. [최종 CI](https://github.com/guseoh/csforge/actions/runs/47746461728) 및 [Chromium 18개 장애 시나리오](https://github.com/guseoh/csforge/actions/runs/47746461697) 성공 확인. 운영 DB 복구/Google OAuth는 미검증.

## 고정 비교 기준
| 단계 | 소스 SHA | 책임 |
|---|---|---|
| Phase 0 | c6d108cff8224c531d5d82e148ef35d9055075e0 | 초기 CSR/auth gate 및 ETag 전 |
| Phase 2 | 94aa65f5246882e6c6eef91256e06330f6a2b962 | Shallow ETag |
| Phase 5 | 2998f6ab742f29ca0f263ae07abbdd07d698b49f | 운영 CSR + Revision + 복구 |

세 커밋의 content tree는 f2233e6b901238e89227eea20eaf83b0e058037c로 동일하다. 비교 SHA는 실제 병합 커밋이다. 제품 코드 변경 없음.

## 첫 측정 계약
- Browser: 동일 CI runner, production-mode 실제 두 빌드, 동일 synthetic fixture, SW 차단, 1440×900, guest/owner, auth 30/850ms, cold context. A-B-B-A 순서로 각 block 20개, 총 80개. Header DOM과 첫 h1 DOM marker(핵심 화면 표시의 근사값), TTFB/FCP/LCP/CLS, HTML/JS encoded body, auth/API 횟수. 실제 운영 네트워크·INP가 아니다. 렌더링 완료 대기와 동일 fixture/측정 코드 적용. Chromium 버전 기록.
- Origin: 같은 CI runner, 세 별도 JVM/PG16.4 Testcontainers, 동일 audit 소스, canonical pack, 각 5 warmup·20 measured full/conditional, 3 routes와 unrelated-change 1건씩 총 363건. Hibernate prepared statement, body, JSON write count/time, 상태/태그/쿠키 이름, elapsed. JVM/컨테이너 순서 편향은 남는다. SQL 수에 Spring Session JDBC/trigger 내부 비용은 포함되지 않는다.
- JSONL 및 환경·실행 로그를 CI artifact로 보존, 집계 스크립트는 SHA/조건/표본 수·상태를 확인한 뒤 중앙값/범위/nearest-rank p95를 출력한다. 10~20개 표본의 p95는 운영 tail 추정이 아니다. 실패 실행을 임의로 빼지 않는다.

## 후속 범위 및 ADR
Phase 3 revision trigger의 격리 쓰기 비용·lock/WAL, 실제 warm/Reader 및 daily flow, 운영 read-only smoke, 이전 Phase 결과 교차 검토, owner/guest와 early304 민감도 분석, 최종 ADR은 첫 측정 결과 이후 별도 반영한다. 운영 요청 비율·비용·INP를 확인할 수 없는 경우 미검증으로 남긴다. 현재 운영 CSR 유지, 선조회 CSR 후보, SSR/SSG/ISR 및 positive TTL 보류. 실제 프로덕션 설정/인프라 추가 없음. 이 문서는 실험 계획이며 아직 측정 완료나 최종 ADR을 뜻하지 않는다.

[Phase 0–1](./initial-rendering-phase-0-1.md) · [Phase 2](./public-http-cache-phase-2.md) · [Phase 3](./content-consistency-phase-3.md) · [Phase 4](./hybrid-rendering-phase-4.md) · [Phase 5](./reliability-phase-5-release-check.md)

## 첫 실측 결과 — 2026-12-07

[Workflow 47750012330](https://github.com/guseoh/csforge/actions/runs/47750012330) browser/origin 성공. [Browser 80건 raw](./phase6/evidence/initial-browser.jsonl), [Browser summary](./phase6/evidence/initial-browser-summary.json), [Origin summary](./phase6/evidence/initial-origin-summary.json). [Browser artifact 16030340936](https://github.com/guseoh/csforge/actions/runs/47750012330/artifacts/16030340936), [Origin raw artifact 16029911277](https://github.com/guseoh/csforge/actions/runs/47750012330/artifacts/16029911277). Browser raw는 실제 job stdout에서 추출, Origin은 CI 집계 stdout을 보존했으며 363개 raw는 artifact에 남아 있다. 다음 실행은 raw origin JSONL도 stdout에 출력한다.

| 조건 (ms) | Header baseline → final | FCP | LCP | CLS |
| --- | --- | --- | --- | --- |
| guest 30 | 95 → 58 | 66 → 80 | 424 → 408 | .02083 → 0 |
| owner 30 | 94 → 59 | 64 → 76 | 420 → 408 | .02083 → 0 |
| guest 850 | 914.5 → 57 | 64 → 76 | 1238 → 1220 | .02083 → 0 |
| owner 850 | 914 → 57.5 | 64 → 76 | 1240 → 1224 | .02083 → 0 |

각 조건 n=10, auth 2→1; guest API 3→2, owner 4→3. Header는 DOM marker이며 LCP나 완전한 사용 가능 시점은 아니다. 850ms guest Header 93.8% 단축, LCP 18ms 단축. FCP 12~14ms 악화도 함께 보고한다. HTML 906B 동일, JS bytes 705612→705366 guest, 438140→437806 owner; 이 값은 encoded body이지 전체 전송 비용이 아니다.

| Concept 348 | baseline | shallow | final |
| --- | ---: | ---: | ---: |
| full SQL | 5 | 5 | 6 |
| conditional SQL | 5 | 5 | 1 |
| conditional status | 200 | 304 | 304 |
| conditional body bytes | 6563 | 0 | 0 |
| conditional JSON writes | 1 | 1 | 0 |
| conditional median ms | 10.020 | 8.769 | 5.281 |
| full median ms | 9.579 | 8.670 | 11.806 |

각 n=20; unrelated Spring area update 뒤 Shallow 304, final 200으로 global revision의 false invalidation 확인. list/area shallow 조건부 응답은 body 0, SQL 1/2 및 JSON write 1 그대로. 서로 다른 JVM의 elapsed는 절대 인과 추정이 아니다. 실제 traffic 비율이 없으므로 Concept SQL 기대값은 session/인증 없이 early304가 가능한 전체 조회 비율 p에서 6−5p; Shallow 5 대비 p>20%일 때만 이 지표가 개선된다. 늦은 304도 6 SQL이므로 단순 304 비율을 p로 대체하지 않는다. 운영 positive TTL을 도입할 이유가 되지 않는다.

## 후속 실험

RevisionWriteAuditTest는 동일 disposable PG에서 **concept_public_revision_update만** on/off ABBA로 바꾼다. 고정 길이 title 변경 1/50/200개 batch 각 block 5회(60건), 실제 canonical bootstrap으로 50개 변경을 되돌리는 ABBA 4건, 별도 행 동시 갱신에서 pg_blocking_pids로 singleton lock 확인 2건. WAL은 cluster-wide insert LSN 차이(배경 WAL·checkpoint 포함 가능), 시간은 JDBC 호출/commit 또는 전체 bootstrap 벽시계. import guard를 우회하는 disjoint DML lock 실험은 메커니즘 확인이지 실제 사용자 동시 import 부하가 아니다. 다른 trigger는 유지하므로 V22 전체 비용의 상한/정확한 총합은 아니다. on/off는 test only, finally 재활성화 및 generation 회전. 실제 canonical 데이터 변경은 disposable DB에만 발생한다.

Reader는 실제 두 CSR artifact를 **공통 final Spring/PostgreSQL**에 연결하여 frontend 차이와 HTTP cache cold/warm을 구분한다. 5회, 30/850ms, guest/owner, cold/reload, 80건. 실제 backend의 단계별 변화는 별도 363건 origin 결과 참조. 테스트 전용 세션이며 Google OAuth가 아니다. owner view 기록이 같은 격리 DB에 누적될 수 있어 완전한 독립 데이터셋이 아니다. browser HTTP cache는 유지하되 SW 차단, hashed assets cache-control 적용, root HTML no-store. 기존 daily route audit를 baseline/final에 동일 파일로 적용하여 20/100 history의 조회 boundedness와 response/latency를 비교한다. 새 workflow 성공 전 후속 결과를 주장하지 않는다. 제품 코드·운영 설정은 변경하지 않는다.

## 두 번째 실행 — Revision 쓰기 실측과 historical budget 차단

[47751715978 / writes-and-daily](https://github.com/guseoh/csforge/actions/runs/47751715978/job/146405831043)에서 RevisionWriteAuditTest는 성공, 66개 실제 JSONL을 [영구 보존](./phase6/evidence/revision-write-47751715978.jsonl)했다. 다음 DailyRouteQueryAuditTest의 역사적 baseline c6d108cf가 history20 Quiz result 9 SQL로 기존 6 SQL 한도를 위반하여 job 실패했다. final 측정까지 도달하지 않았으므로 현재 회귀라고 단정하지 않는다.

| Concept update rows | OFF p50 ms | ON p50 ms | OFF WAL B | ON WAL B |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 0.351763 | 0.455807 | 2268 | 2344 |
| 50 | 2.279349 | 3.096604 | 123832 | 131488 |
| 200 | 8.109621 | 9.708162 | 585004 | 598196 |

각 n=10, ON delta 1/50/200, OFF delta 0. 실제 canonical bootstrap 50개 변경 복구 ON 1292.748/977.016ms, OFF 1141.752/1057.767ms; WAL ON 294728/294160, OFF 291400/289736B. n=2/arm 및 전체 bootstrap 변동이 커 인과/절대 처리량 판단 불가. disjoint DML OFF blocked=false 1.442ms, ON blocked=true 20.795ms; 관찰용 poll/release가 ON 시간에 포함, 일반 lock 대기 분포가 아니다. 200개 batch의 추가 wall ~1.60ms와 WAL ~13.2KB는 이 격리 조건의 관측값. trigger는 concept UPDATE 하나만 비교했다. 별도의 실제 origin 363개 [raw](./phase6/evidence/origin-47751715978.jsonl)도 stdout에서 보존했다.

기준선 측정 자체를 실패시키면 기존 부채와 신규 regression을 구분할 수 없다. 기본 opt-in audit의 기존 hard assertion은 그대로 유지한다. 먼저 전체 report를 남기고, 두 고정 SHA를 명시한 comparative audit에서만 기존 budget 위반을 경고/보고한다. 동일 두 report를 비교하는 독립 gate가 모든 route의 SQL·중복 SQL shape 증가, 신규 budget 위반, 누락된 route를 실패시킨다. 두 SHA 모두 이미 기존 한도를 초과하면 그 항목은 현재/역사적 부채로 명시하고 기존 기준을 충족했다고 보고하지 않는다. 이후 실제 결과를 근거로 필요한 수정 또는 별도 후속 범위를 판정한다. 제품 코드 변경 없음. 새 비교 실행 전 final 결과 미확인.

## Reader cold/warm 실측 (47751715978)

[Reader job](https://github.com/guseoh/csforge/actions/runs/47751715978/job/146405831185) 성공. stdout의 동일한 행이 Gradle 및 cat에서 2회 출력되어 key(SHA, iteration, delay, owner, warm)별 완전 동일 중복만 제거했다. [80개 raw](./phase6/evidence/reader-47751715978.jsonl) 및 [집계](./phase6/evidence/reader-47751715978-summary.json), [artifact 16030871200](https://github.com/guseoh/csforge/actions/runs/47751715978/artifacts/16030871200). 두 frontend의 공통 origin은 final SHA이며 각 조건 n=5.

| auth/사용자/cache | baseline LCP ms | final LCP ms |
| --- | ---: | ---: |
| 30 guest cold | 524 | 528 |
| 30 guest warm | 436 | 416 |
| 30 owner cold | 572 | 564 |
| 30 owner warm | 464 | 460 |
| 850 guest cold | 1344 | 1324 |
| 850 guest warm | 1256 | 1240 |
| 850 owner cold | 1384 | 1356 |
| 850 owner warm | 1292 | 1272 |

850 guest cold heading 1295.4→1275ms, owner 1325.1→1300ms. Guest origin calls 3→2, owner 5→4, CLS .02083→0, FCP 증가(예: guest 850 cold 88→120ms). warm JS network bytes p50=0, guest cold public GET 200/warm304, private GET 200. 기존 빌드도 final origin의 HTTP 캐시를 사용하므로 이 실험의 304는 Phase 0 backend의 304 지원을 증명하지 않는다. 브라우저 측 성능 차이는 작으며 운영 사용자 분포/INP/비용 추정에 사용할 수 없다.

## ADR 후보 — 최종 비교 후 확정

[최종 아키텍처 ADR 초안](./phase6/architecture-adr.md)을 추가했다. 기존 운영 구현을 유지하는 판단, 채택하지 않은 대안 및 재검토 trigger를 구체화한다. Daily comparison의 새 결과와 기존 부채 처리, 최신 전체 CI 확인 및 사용자 병합 승인 전 최종 accepted/완료로 표시하지 않는다.

## Daily Route 최종 비교 — 47752290054

[비교 workflow](https://github.com/guseoh/csforge/actions/runs/47752290054)의 browser/origin/writes-and-daily/reader 모두 성공. [daily job](https://github.com/guseoh/csforge/actions/runs/47752290054/job/146407670354), [artifact](https://github.com/guseoh/csforge/actions/runs/47752290054/artifacts/16030538403), [전체 비교 결과 26개](./phase6/evidence/daily-comparison-47752290054.json). history20 12개 및 history100 14개, 동일 fixture. 각 route warmup 1 + 3 calls, latency median, SQL/entity/response는 마지막 call. SQL 및 duplicate shape 신규 증가 0개. 아래는 history100 대표 수치이다.

| Route | SQL 기존→최종 | 최종 중복 shape | p50 ms 기존→최종 |
| --- | --- | ---: | --- |
| Dashboard | 12→12 | 0 | 46→37 |
| Concept detail | 7→7 | 0 | 15→11 |
| Quiz generation | 23→23 | 2 | 22→19 |
| Quiz resume | 5→5 | 0 | 21→10 |
| Quiz result | 9→9 | 0 | 38→16 |
| Wrong note list | 5→5 | 0 | 54→30 |
| Review list | 4→4 | 0 | 35→26 |
| Search | 2→2 | 0 | 566→542 |

Quiz result 9 SQL(limit6) 및 Review list 4 SQL(limit3)의 기존 budget 위반이 history/page size별 5개 조건에 남았다. baseline/final 모두 동일하므로 신규 회귀는 아니다. Dashboard/Quiz generation은 기존 hard budget이 없고, Search는 SQL 횟수 자체가 병목의 충분한 설명이 아니다. 작은 n, 별도 JVM, 캐시/JIT 및 seed/order 영향 때문에 elapsed 차이는 개선 인과로 단정하지 않는다. 기존 strict 감사 계약 유지. 새 comparative parser가 **정확한 26개 dataset/route key**를 요구하도록 보강했다. 두 report가 같은 경로를 누락하더라도 통과할 수 없게 한다. [후속 Issue #370](https://github.com/guseoh/csforge/issues/370)에 부채·원본·완료 기준을 기록했고 승인 전 별도 구현하지 않는다.

[ADR](./phase6/architecture-adr.md)은 관측된 근거를 종합한 최종 후보이다. 기존 운영 CSR, PostgreSQL, global revision 및 현재 복구 설계 유지. SSR/positive TTL 등은 보류, 추가 인프라 도입 없음. 이전 CI 성공은 새 HEAD의 성공과 별개이며 최신 #369 CI, 사용자 승인 및 실제 merge 확인 전 Phase6를 종료하지 않는다.
