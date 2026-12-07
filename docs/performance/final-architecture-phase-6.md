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
