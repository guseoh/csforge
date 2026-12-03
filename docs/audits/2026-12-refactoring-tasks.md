# CSForge 리팩토링·개선·확장 Task 계획

- **작성일**: 2026-12-03
- **상위 설계**: [2026-12-refactoring-expansion-design.md](2026-12-refactoring-expansion-design.md)(이하 "설계서")
- **기준 코드**: `origin/dev` `3ff08420`. 운영 사이트는 `main` 배포본이라 `dev`의 #350 UI 개선이 아직 반영되지 않았다. 운영에서 관찰한 문제는 **각 Task 첫 단계에서 `dev`로 재현을 확인**한다.
- **이미 `dev`에서 해결되어 제외한 항목**: 지난 복습일의 "복습 예정" 표시(#350에서 `기한 지남`으로 수정), 미답변의 오답 노트 등록(#175에서 제외 처리).

---

## 1. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 브랜치·PR | `dev`에서 Task별 브랜치(`task/T02-short-answer-grading` 형식). PR 대상은 `dev`. Task 하나 = PR 하나가 기본이고, L 규모는 PR을 나눈다 |
| 운영 반영 | `dev → main` 병합 때 `Repository Validation`이 백엔드를 배포하고, `Production content synchronization`이 콘텐츠를 `APPLY` 모드로 동기화한다. **콘텐츠 Task는 병합 전에 문항 동기화 방식(`QUESTION_PLAN → QUESTION_APPLY` 수동 실행 여부)을 확인**한다 |
| 검증(프런트) | `cd frontend` → `npm run lint` → `npm test` → `npm run build` |
| 검증(백엔드) | `cd backend` → `.\gradlew.bat test` → `.\gradlew.bat build`(CI와 동일) |
| 검증(화면) | T01 시각 회귀 기준선이 생긴 뒤부터 UI Task는 1280×900, 1440×900 × light/dark 스크린샷 차이를 PR에 첨부 |
| 코드 규칙 | `AGENTS.md` §7: 엔티티 정적 팩토리, API DTO는 api 패키지, `@Transactional`은 application, 클래스 Javadoc 1줄, JDBC 금지 |
| 규모 | S ≤ 2일, M 3~7일, L 1~3주(1인 + 에이전트 기준) |

---

## 2. 결정 게이트

2026-12-03 사용자 결정으로 **전 항목 권장안을 확정**했다.

| ID | 결정 | 해당 Task | 확정 내용 |
|---|---|---|---|
| D0 | 로컬 미커밋 89파일(UI 감사 구현분) 유지 여부 | T00 | 유지. `dev` 위로 옮긴 뒤 T07·T08 입력으로 사용 |
| D1 | 문체 통일 | T28 이후 콘텐츠 웨이브 | 이다체 통일. 일괄 변환 없이 재집필 웨이브에서 함께 적용 |
| D2 | 영역 상세 학습 레일 | T11 | 제거하고 주제 아코디언으로 대체. T11에서 `DESIGN.md` §3 보존 계약을 함께 개정 |
| D3 | Spring 확장 규모, 신규 영역 | T29, F12 | Spring/JPA 확장(37 → 약 90개념) 우선, 신규 영역은 보류 |
| D4 | AI 기능 범위 | F05·F06 | 선택 기능, 로컬 모델 허용, 유료 API 필수화 금지 |
| D5 | 문제 세트 서버 저장 | F07 | 허용(정본 데이터 저장이며 기기 간 동기화 기능이 아님) |
| D6 | 정확도 분모, #175 이전 미답변 오답 데이터 | T06 | 정확도 분모에서 미답변 제외. 데이터 정리는 시행하되 **대상 건수 보고 후 삭제 직전에 별도 확인** |
| D7 | 주제 집중 학습 화면의 역할 | T13 | "주제 학습 세션"으로 재정의 |

---

## 3. 순서와 병행 레인

```
레인 A (정확성·백엔드)   T00 → T02 → T04 → T06 ──────────────→ T16 ─────────────→ T21(선택)
레인 B (UI)             T00 → T01 → T07 → T08 → T09 → T10 → T11 → T12 → T13 → T14 → T15 → T17 → T18 → T19
                                   ↑ T03·T05는 T00 직후 언제든                         ↑ T16 필요
레인 C (콘텐츠·시각화)   T20(품질 리포트, T00 이후 병행) → T22 → T23~T26(파일럿) → T27(확산)
                                   T28(문체 결정) → T29~T36(콘텐츠 웨이브, T20·T16 이후)
기능 백로그             F01~F12: 해당 레인 작업이 끝난 뒤 개별 구체화
```

| 순번 | Task | 레인 | 규모 | 선행 | 결정 |
|---:|---|:-:|:-:|---|:-:|
| 1 | T00 작업 기준선 정리 | 공통 | S | — | D0 |
| 2 | T01 시각 회귀 기준선 | B | M | T00 | — |
| 3 | T02 단답 채점 정규화 | A | S | T00 | — |
| 4 | T03 한글 강조 렌더링 수정 | B | S | T00 | — |
| 5 | T04 정답 단서·정합성 콘텐츠 수정 | A | M | T02, T03 | — |
| 6 | T05 URL 직렬화·Markdown 미리보기 평문화 | B | S | T00 | — |
| 7 | T06 정확도 정의·미답변 데이터 정리 | A | S~M | T00 | D6 |
| 8 | T20 콘텐츠 품질 리포트 | C | M | T00 | — |
| 9 | T07 디자인 토큰·타이포·`@layer` | B | M | T01 | — |
| 10 | T08 CSS 통합 | B | L | T07 | — |
| 11 | T09 공용 컴포넌트 | B | M | T07 | — |
| 12 | T10 로그인 `AuthPanel` | B | M | T09 | — |
| 13 | T11 영역 상세: 커리큘럼 지도 | B | L | T09 | D2 |
| 14 | T12 개념 상세: 마무리 패널·드로어 | B | L | T09 | — |
| 15 | T13 주제 학습 세션 | B | M | T11, T12 | D7 |
| 16 | T14 홈·전체 학습 목록 | B | M | T09, T06 | — |
| 17 | T15 문제 설정·풀이 | B | M | T09 | — |
| 18 | T16 서술형 rubric 스키마 | A | M | T00 | — |
| 19 | T17 결과·자기채점 | B | L | T15, T16, T06 | — |
| 20 | T18 오답 노트·복습 | B | M | T17 | — |
| 21 | T19 검색·비교·북마크·가져오기 | B | M | T09, T05 | — |
| 22 | T21 단답 `answerSpec` 구조화(선택) | A | M | T02, T20 | — |
| 23 | T22 시뮬레이션 키트 v2 기반 | C | L | T09 | — |
| 24 | T23~T26 시각화 파일럿 4종 | C | M×4 | T22 | — |
| 25 | T27 시각화 확산 | C | L | T23~T26 | — |
| 26 | T28 문체 기준 확정 | C | S | — | D1 |
| 27 | T29~T36 콘텐츠 웨이브 | C | L | T20, T16, T28 | D3 |

---

## 4. Task 상세

### T00 작업 기준선 정리 (S, 결정 D0)

- **목적**: `dev`와 33커밋 차이 나는 로컬 `refactor`를 정리하고, 모든 Task가 같은 기준에서 시작하게 한다.
- **작업**
  1. 로컬 미커밋 변경을 보존한다(`git stash push -u` 또는 패치 파일로 저장).
  2. `origin/dev`에서 `task/T00-baseline`을 만든다.
  3. 보존한 변경을 적용한다. #350과 겹치는 파일(`foundation.css`, `header-search.css`, `learning-workspace.css`, `UtilityMenu.tsx` 등)의 충돌을 해결한다.
  4. 미추적 파일 정리: `backend/bin/`(IDE 산출물)은 `.gitignore`에 추가하고, `untitled.md`(빈 파일)는 삭제를 제안한다. `docs/evidence/*`는 내용을 확인한 뒤 결정한다. `docs/audits/` 문서 3개(UI 감사, 설계서, 이 문서)는 커밋한다.
- **제외**: 기능 변경, 디자인 변경.
- **완료 기준**: 프런트·백엔드 검증 명령 통과, PR이 `dev`에 병합됨.

### T01 시각 회귀 기준선 (M)

- **목적**: CSS 통합(T07·T08) 전에 "의도하지 않은 변화 0"을 증명할 기준을 만든다.
- **범위**: 기존 브라우저 QA 워크플로(`.github/workflows/*-qa.yml`)의 Playwright 하네스와 격리 API fixture 방식을 재사용한다.
- **작업**
  1. fixture 데이터로 다음 화면 상태를 만든다: 홈(진행 중 퀴즈 있음/없음), 학습 목록, 영역 상세, 개념 상세(일반·시각화 포함), 문제 설정, 풀이, 결과(오답·미답변·자기채점 대기), 오답 목록·상세, 복습, 검색 결과, 비교, 북마크(빈 상태), 로그인 상태 5개.
  2. 1280×900, 1440×900 × light/dark 스크린샷을 기준선으로 저장하고, PR마다 차이 이미지를 아티팩트로 남기는 워크플로를 추가한다(처음에는 비차단).
- **완료 기준**: 기준선 생성, 같은 커밋 재실행 시 차이 0(폰트 렌더링 흔들림 허용치 문서화).

### T02 단답 채점 정규화 (S, P0)

- **목적**: 부호가 다른 오답을 정답 처리하는 문제와 단위 표기 때문에 맞는 답을 오답 처리하는 문제를 고친다.
- **범위**: `backend/.../quiz/application/grading/ShortAnswerGradingStrategy.java`. 정규화 규칙이 길어지면 같은 패키지의 package-private `ShortAnswerNormalizer`로 분리한다.
- **규칙**
  - 유니코드 NFKC 정규화, 소문자화, 양끝 백틱 제거(현행 유지).
  - `-`는 **양쪽이 글자·숫자일 때만** 구분자로 본다(`write-back` = `write back`). 숫자 앞의 `-`(부호)는 보존한다(`-128` ≠ `128`).
  - 숫자와 단위 사이 공백을 통일한다(`2μs` = `2 μs`). `µ`(U+00B5)와 `μ`(U+03BC)는 같은 글자로 본다.
  - `_`와 연속 공백은 공백 하나로 합친다(현행 유지).
- **제외**: 한국어 접속어(`과/와/및`) 분해. 별칭은 T04에서 콘텐츠의 `acceptedAnswers`로 보강한다. 과거 Attempt 재채점은 하지 않는다(이력 보존).
- **테스트**
  - `ShortAnswerGradingStrategyTest` 파라미터화: 검토안 8개 입력 + 음수 오답 + 단위 붙여쓰기 + 하이픈 복합어.
  - `ShortAnswerSelfConsistencyTest`(신규): 정본 콘텐츠의 단답 134문항에서 모든 `acceptedAnswers`가 자기 문항에서 정답 처리되고, 음수 답의 부호를 뒤집은 입력은 오답 처리되는지 확인한다.
- **완료 기준**: 검토안 P0·P1 사례 5건이 기대 판정과 일치, 기존 테스트 통과.

### T03 한글 강조 렌더링 수정 (S, P0)

- **목적**: `**B의 IP(\`192.168.1.20\`)**의`처럼 인라인 코드·괄호를 포함한 강조 뒤에 조사가 붙으면 `**`가 그대로 노출되는 문제를 고친다.
- **범위**: `frontend/src/lib/remark-korean-strong.ts`(+ 테스트), `MarkdownContent.test.tsx`.
- **작업**: 닫는 `**` 앞이 문장부호이고 뒤가 한글인 경우(CommonMark right-flanking 실패)를 인라인 코드·링크·괄호가 섞인 자식 노드까지 처리하도록 플러그인을 보강한다.
- **테스트**: 조합 fixture(코드·링크·괄호 + 조사 12종)를 추가한다. 정본 콘텐츠의 모든 문항 본문·보기·해설을 렌더링해서 **`**` 문자가 남는 경우 0건**인지 검사하는 테스트를 추가한다(콘텐츠 JSON을 읽는 기존 contract 방식).
- **완료 기준**: 운영 `/quiz/40` Q2(ARP) 보기 D가 굵게 렌더링됨. 전체 렌더링 잔존 0건.

### T04 정답 단서·정합성 콘텐츠 수정 (M)

- **목적**: 설계서 1.2와 검토안의 콘텐츠 결함을 고친다.
- **범위**: `content/**/questions.json`, 해당 Concept Markdown, 백엔드 contract test.
- **작업**
  1. **굵게 단서 39문항**: 보기의 `**`를 제거한다. 강조가 필요한 근거는 `rationaleMarkdown`이나 해설로 옮긴다. 대상 목록은 스크립트로 추출해 PR 본문에 첨부한다(예: `computer-architecture.core.cache-organization.fully-associative-cache.q5`).
  2. **HEAD 문항**: `DELETE와 삭제 의미` 개념 연결을 GET·HEAD 개념으로 옮긴다. 해설에 RFC 9110 §9.3.2의 헤더 생략 조건을 추가한다.
  3. **cgroup 해설**: 한도 도달 → 회수 시도 → 회수 불가 시 OOM 순서를 복구하고, CPU 스로틀링을 따로 설명한다.
  4. **단답 별칭**: `주파수의 역수`, `기능 요구사항, 비기능 요구사항` 등 검토안 사례를 `acceptedAnswers`에 추가한다(T02로 해결되지 않는 것만).
  5. **차단 규칙 추가**: 공용 contract test(`CanonicalQuestionQualityContractTest` 신규)에 "보기 강조가 정답에만 있으면 실패" 규칙을 넣는다.
- **완료 기준**: 차단 규칙 통과, 정본 bootstrap 멱등성 테스트 통과(변경 문항만 `UPDATED`), 운영 동기화 절차 확인 기록.

### T05 URL 직렬화·Markdown 미리보기 평문화 (S)

- **작업**
  1. **`bookmarked=%22false%22`**: `frontend/src/lib/learning-search.ts`의 `z.enum(['true','false'])`가 라우터 기본 JSON 직렬화 때문에 따옴표째 들어간다. boolean 스키마로 바꾸거나 해당 라우트의 search 직렬화를 조정한다. 기존 `%22false%22` URL도 계속 해석되게 한다.
  2. **검색 결과 제목 Markdown 노출**: `SearchPage.tsx`의 결과 제목이 표 구문·백틱을 그대로 보여 준다. `frontend/src/lib/markdown.ts`의 평문 변환을 표·인라인 코드·목록까지 확장하고 제목에 적용한다. 하이라이트 위치 보존을 테스트한다.
  3. **복습 미리보기 "코드 블록"**: `markdown.ts`가 코드 블록을 `' 코드 블록 '`으로 치환한다. 미리보기에서는 코드 첫 줄을 모노스페이스로 보여 주는 옵션을 추가한다(`ReviewPage`·오답 목록에 적용).
- **완료 기준**: 단위 테스트, 검색어 "트랜잭션" 결과 제목에 `|`·백틱 0건.

### T06 정확도 정의·미답변 데이터 정리 (S~M, 결정 D6)

- **작업**
  1. **정확도 정의**: `QuizPerformance.finalizedCount()`가 미답변을 포함한다. 결정에 따라 `accuracy()`의 분모를 `correct + wrong`으로 바꾸고, 미답변은 별도 수치로 노출한다. 영향 범위: 결과·이력·홈 최근 풀이·학습 진단(`QuizApiMapper`, dashboard 집계). 이름이 바뀌는 메서드는 의미가 드러나게 짓는다(`gradedCount()`).
  2. **#175 이전 데이터**: 모든 시도가 `UNANSWERED`인데 오답 노트가 있는 문항을 조회하는 읽기 전용 쿼리(JPQL)로 건수를 보고한다. 승인 후 해당 WrongNote와 ReviewSchedule을 정리한다. 정리 방식(일회성 Flyway 마이그레이션 vs 운영 DB 수동 SQL + 백업)도 승인 때 함께 정한다.
- **테스트**: `QuizPerformanceTest` 경계값(전부 미답변 → 정확도 없음), API 응답 contract.
- **완료 기준**: `/quiz/34/result` 같은 사례가 `확정 2문항 중 1개 정답 · 미답변 8`로 계산됨.

### T20 콘텐츠 품질 리포트 (M, T00 이후 병행)

- **목적**: 콘텐츠 웨이브의 진척을 수치로 관리한다(설계서 3.6).
- **범위**: 백엔드 테스트 소스(`importcontent` 테스트 패키지, `AreaContentInventory` 재사용), CI 아티팩트.
- **작업**
  - 리포트 생성기: 영역별 얇은 개념(레벨별 최소 글자), 코드 블록 수, 시각자료 없음, ASCII 도식 수, 길이 단서 비율, 해설 길이, rubric 보유율, 문체 혼용 수치를 계산해 `build/reports/content-quality.{json,md}`로 출력한다.
  - 차단 규칙(테스트 실패): 굵게 단서(T04), 단답 자기 일관성(T02), 커리큘럼 `visualization: DIAGRAM`인데 SVG/viz 없음.
  - 경고 규칙(리포트만): 나머지.
  - `Repository Validation`에 리포트 아티팩트 업로드 단계를 추가한다.
- **완료 기준**: 설계서 3.1 표와 같은 수치가 리포트로 재현됨.

### T07 디자인 토큰·타이포·`@layer` (M)

- **범위**: `frontend/src/foundation.css`, `main.tsx`(CSS import 40개), `density.css`.
- **작업**
  1. `@layer reset, tokens, base, layout, components, pages, overrides;` 선언을 첫 CSS에 둔다.
  2. 토큰: 간격 7단계(4·8·12·16·24·32·48), 컨트롤 높이 3단계(32·38·42), 타이포 7단계(12·13·15·16·18·22·30), 의미 색(상태 success/warning/error의 surface·border·text).
  3. 데스크톱 `html { font-size: 14px }` 축소를 없애고, 화면당 글자 크기를 7종 이하로 맞춘다.
  4. 토큰 파일 밖의 hex 색·px 글자 크기를 찾는 검사를 vitest 테스트로 추가한다(Stylelint 도입은 새 의존성이므로 승인 시에만).
- **완료 기준**: 시각 차이는 글자 크기 하한 상향분만 있음(PR에 차이 이미지 첨부). 결과 화면의 12px 미만 텍스트 0개.

### T08 CSS 통합 (L, PR 3~4개)

- **목적**: 순서 의존 덮어쓰기(`step5-corrections`, `step6-qa-corrections`, `step6-learning-area`, `step7-quiz`, `step7-result-width`, `step8-review`, `step8-wrong-note-alignment`, `ui-refresh`, `density`, `topic-focus` 등)를 없앤다.
- **작업**: 화면군별(학습 / 문제 / 오답·복습 / 공통) 규칙을 해당 페이지·컴포넌트 CSS로 옮기고 `@layer`에 배치한다. 보정 파일은 삭제한다.
- **완료 기준**: CSS 48개 → 약 20개, `overrides` 계층 비어 있음, **시각 차이 0**.

### T09 공용 컴포넌트 (M)

- **범위**: `frontend/src/components/ui/`(신규).
- **컴포넌트**: `Button`(sm/md/lg × primary/secondary/text), `Disclosure`, `Drawer`(native `<dialog>`, 포커스 가두기, Esc, 포커스 복귀), `OverflowMenu`(⋯), `StatusIcon`(미학습/학습 중/완료/복습 필요), `ProgressLine`(2단: 읽는 중·완료), `EmptyState`(제목·설명·CTA 슬롯), `ConceptRow`, `TopicAccordion`.
- **규칙**: 컴포넌트마다 키보드·ARIA 테스트를 둔다. 이 Task에서는 기존 화면에 적용하지 않고, 화면 Task(T10~T19)가 적용한다.
- **완료 기준**: 테스트 통과, 사용 예시는 T01 fixture 화면 하나에서 확인.

### T10 로그인 `AuthPanel` (M)

- **설계**: 설계서 2.5.4.
- **프런트 범위**: `LoginPage.tsx`, `LoginModal.tsx`, `AuthRecoveryActions.tsx`, `AuthGate.tsx`, `router.tsx`(`AuthActions`의 `Cloud 환경` 문구), `auth.css`. 신규 `AuthPanel.tsx`, `useGoogleSignIn.ts`, Google G 로고 SVG(로컬 자산).
- **작업**
  1. 상태 5개(`sign-in`, `checking`, `denied`, `oauth-failed`, `session-error`)를 렌더링하는 `AuthPanel`을 만들고 페이지·모달이 공유한다.
  2. `requestLogin(url, action)`에 행동 enum(`QUIZ`, `PROGRESS`, `NOTE`, `WRONG_NOTE`, `REVIEW`, `BOOKMARK`)을 추가하고 모달 제목에 매핑한다. 링크 가로채기는 경로로 행동을 추론한다(`/quiz` → `QUIZ`).
  3. 버튼 진행 상태·중복 클릭 방지, `error=cancelled` 토스트, `/login` 최소 헤더(로고 홈 링크).
  4. 사용자 노출 문구에서 `Cloud`를 제거한다.
- **백엔드 범위**: `security/config/CloudSecurityConfiguration.java`와 접근 거부 처리기.
  1. 허용되지 않은 계정의 세션 API 403 응답 본문에 `{"code":"ACCOUNT_NOT_ALLOWED","maskedEmail":"g••••@gmail.com"}`를 넣는다. 마스킹은 서버에서 하고 `global.api` 오류 계약을 따른다.
  2. `DefaultOAuth2AuthorizationRequestResolver`에 `setAuthorizationRequestCustomizer`로 재로그인 경로에서만 `prompt=select_account`를 추가한다(예: `/oauth2/authorization/google?select=1`).
- **테스트**: 프런트(상태별 렌더링, 중복 클릭, 맥락 문구), 백엔드(403 본문 스키마·마스킹, 인가 요청 파라미터).
- **완료 기준**: 설계서 2.5.4 수용 기준. 거부 → 다른 계정 선택은 실계정으로 수동 확인.

### T11 영역 상세: 커리큘럼 지도 (L, 결정 D2)

- **설계**: 설계서 2.4 "영역 상세".
- **범위**: `AreaPage.tsx`(+test), `AreaLearningRail.tsx`(영역 화면에서 제거), `learning-search.ts`(`topic` 파라미터 유지), 관련 CSS.
- **작업**
  1. 헤더: 영역 제목 · 진행 한 줄(`ProgressLine`) · 주 CTA 1개(`다음: {개념} 이어 읽기`) · 보조 링크(`이 영역 문제 풀기`, `⋯`).
  2. 본문: `TopicAccordion`(현재 주제만 펼침) + `ConceptRow` 1열(제목 전체, `StatusIcon`, 레벨 배지, hover/focus 때 `비교`·`문제`).
  3. 필터는 상단 툴바로 옮기고 기본으로 접는다. URL 상태 보존(기존 계약)은 유지한다.
  4. `문제 풀이 근거 확인하기`는 주제 행의 정답률 팝오버로 옮긴다.
- **백엔드 확인**: 주제별 개념 진행·정답률이 기존 영역 API에 있는지 확인한다(레일이 `0/6`을 표시하므로 진행은 있음). 없으면 같은 Task에서 쿼리를 추가한다(N+1 금지).
- **완료 기준**: 화면에 개념 목록 1회만 노출, 제목 말줄임 0건, 주 CTA 1개, 키보드로 아코디언·행 조작 가능.

### T12 개념 상세: 마무리 패널·드로어 (L)

- **설계**: 설계서 2.4 "개념 상세".
- **범위**: `ConceptPage.tsx`, `ConceptLearningRail.tsx`(→ 주제 목차 드로어), `ConceptArticleToc.tsx`(본문 제목만), `ActiveRecallSection.tsx`·`InterviewRecallSection.tsx`(마무리 패널 안에서 접힘), 개인 노트(→ `NoteDrawer`, 단축키 `N`), `LearningInsightsSection`(→ 한 줄 통계), 하단 관련 개념 목록(삭제), CSS.
- **작업**
  1. 레일 접힘 상태를 화면 유형별로 따로 저장하고, 개념 화면 기본값은 접힘으로 한다(sessionStorage 키 분리).
  2. 상단 고정 작업 바와 하단 `학습 마무리`를 합친다. 하단 패널이 화면 밖에 있을 때만 상단 미니 바를 띄운다.
  3. 본문 테두리 박스를 없애고, 도식은 960px까지 확장한다.
  4. 노트 자동 저장, 시각화 조작 상태 보존(기존 계약)을 유지한다.
- **완료 기준**: 본문 이후 영역 약 600px 이하(1440 기준), 주제 개념 목록 노출 1곳(드로어), 목차에 도구 링크 0개.

### T13 주제 학습 세션 (M, 결정 D7)

- **범위**: `TopicFocusPage.tsx`(+test), 라우트 `/learning/{area}/topics/{id}/focus`.
- **작업**: 주제 개념들을 순서대로 집중 레이아웃으로 읽는다(상단 `3/9`, 하단 `다음 개념`). 마지막 개념 뒤에 해당 주제 문제 세트(기본 5문항)를 시작한다. 진행 위치는 기존 개념 진행 상태에서 계산하고 새 테이블은 만들지 않는다.
- **완료 기준**: 영역 상세 주제 섹션과 내용 중복 없음, 세션 도중 이탈 후 재진입하면 다음 미완료 개념부터 시작.

### T14 홈·전체 학습 목록 (M)

- **설계**: 설계서 2.5.3 "홈", "전체 학습 목록".
- **범위**: `DashboardPage.tsx`, `LearningPage.tsx`, `LearningInsightsSection.tsx`, 백엔드 quiz 이력·dashboard 조회.
- **작업**
  1. 홈 맨 위에 "이어서 할 일" 1개(우선순위: 진행 중 퀴즈 > 기한 지난 복습 > 이어 읽기)를 두고, 나머지는 한 줄 링크로 둔다.
  2. **퀴즈 세션 이름**: 이력 응답에 범위 요약(`운영체제 · 스케줄링 10문항`)을 추가한다. `QuizHistoryItemView`에 application 계층에서 계산한 `scopeLabel`을 넣고, API 응답에 매핑한다.
  3. 영역 진행 2단 막대(읽는 중·완료). 필요한 "학습 중 개념 수"가 dashboard 응답에 없으면 추가한다.
  4. 정확도에 표본 수 병기(n<10이면 `n=3`).
  5. `/learning`은 15개 영역 색인 표만 남기고(정렬 가능), 최근 본 개념·콘텐츠 상태 문구는 제거한다.
- **완료 기준**: 설계서 2.5.2 "정본 위치" 표 준수, 빈 상태 카드 높이 ≤ 한 줄.

### T15 문제 설정·풀이 (M)

- **범위**: `QuizSetupPage.tsx`, `SavedQuizSets.tsx`, `QuizSessionPage.tsx`, CSS.
- **작업**
  1. 설정: 진행 중 퀴즈가 있으면 그것을 주 CTA로 둔다. 빠른 시작 3개와 저장한 세트를 프리셋 칩 한 줄로 합친다. 직접 설정은 접는다. 하단 고정 바 높이만큼 여백을 확보한다(겹침 해소). 개념에서 들어오면 한 줄 확인 화면(개념명·문항 수·시작)을 보여 준다.
  2. 풀이: 문항 목록 그리드를 기본으로 접고 진행 점 표시로 대체한다. `1~4` 보기 선택, `Enter` 다음 단축키를 추가한다(입력창 포커스 때는 비활성).
- **완료 기준**: 1440×900 첫 화면에서 시작 버튼 노출, 겹침 0, 단축키 테스트.

### T16 서술형 rubric 스키마 (M)

- **설계**: 설계서 3.3.
- **범위**: `question` 도메인, Import 파서·검증·diff, 공개/비공개 문항 API, 프런트 타입.
- **작업**
  1. 엔티티 `QuestionRubricItem`(question, itemKey, pointMarkdown, required, displayOrder)을 만들고, 생성은 `Question`의 의도 메서드(`replaceRubric(...)`)로 한다. 유니크 `(question_id, item_key)`, Flyway `V19__question_rubric.sql`.
  2. Import: `rubric[]` 파싱, 키 중복·빈 문구·서술/시나리오 외 유형 사용 시 오류. 재수입은 `itemKey` 기준으로 멱등하게 처리한다.
  3. API: 결과·오답 상세 응답에 rubric을 포함한다(필요한 화면만 로딩해 과다 조회 방지).
  4. 콘텐츠 규칙: 지금은 선택 필드로 둔다. 신규 서술형 문항은 rubric 2개 이상이 필요하다(T20 경고 → 이후 차단).
- **제외**: 자기채점 시 체크한 항목 저장(이후 F 백로그).
- **완료 기준**: Import 통합 테스트(Preview → Apply → 재수입 `UNCHANGED`), 샘플 rubric 3문항을 콘텐츠에 추가(cgroup 문항 포함).

### T17 결과·자기채점 (L)

- **설계**: 설계서 2.5.3 "문제 결과".
- **범위**: `QuizResultPage.tsx`(+test), `ChoiceRationaleReview.tsx`, CSS.
- **작업**
  1. 요약 한 줄(T06 정의), 주제별 결과는 한 줄로 두고 펼칠 수 있게 한다.
  2. 그룹 3개: 틀린 문제 / 자기채점 대기(한 문항씩, rubric 체크리스트, 판정 후 다음) / 풀지 않은 문제(제목만 + `이어서 풀기` 1개).
  3. 문항별 액션은 `OverflowMenu` 하나로 줄이고, 하단에 일괄 `틀린 문제만 다시 풀기`를 둔다.
  4. 정답이면 답을 한 번만 표시, 오답이면 내 선택과 정답의 차이를 먼저 보여 주고 나머지 보기는 접는다. 단답 별칭은 접는다(검토안).
  5. 제목 2줄 표시.
- **완료 기준**: 측정 사례(10문항, 정답 1·오답 1·미답변 8)에서 버튼 ≤ 4개, 펼친 문항 ≤ 450px, 키보드만으로 자기채점 완료 가능.

### T18 오답 노트·복습 (M)

- **설계**: 설계서 2.5.3 "오답 노트", "복습".
- **범위**: `WrongNotesPage.tsx`, `WrongNoteDetailPage.tsx`, `ReviewPage.tsx`, `wrong-note-search`·`review-search`, 백엔드 복습 세션 생성.
- **작업**
  1. 오답 목록: 필터 그룹 2개를 세그먼트 하나(`지금 복습할 것`/`예약됨`/`정리 완료`/`전체`)로 합치고, 날짜를 상대 표기한다(`68일 지남`).
  2. 오답 상세: 내 답 | 모범답 | rubric 3단 비교. 미답변 시도만 있으면 `아직 풀지 않은 문제` 상태를 보여 준다.
  3. 복습: `오늘의 복습 세트`(기본 15개)로 시작한다. 복습 세션 생성 API에 개수 상한이 없으면 `limit`을 추가한다(선정: 기한 오래된 순 + 주제 분산). 스케줄 규칙 1→3→7→14일은 바꾸지 않는다. 목록은 영역·주제로 묶는다.
- **완료 기준**: 같은 수치 반복 표시 0회, 32개가 밀린 상태에서 15개 세트 시작 가능.

### T19 검색·비교·북마크·가져오기 (M)

- **설계**: 설계서 2.5.3 해당 항목.
- **작업**
  1. 검색: 유형별 그룹(개념·문제 상위 5 + `더 보기`, 내 기록), 일치 문장 snippet, 필터는 유형 탭 + 영역 + 레벨만 남긴다. 기존 검색 API의 유형 필터로 충분한지 먼저 확인하고, 부족하면 그룹 응답을 추가한다(정렬·페이지 안정성 유지, `ILIKE` 방식 유지).
  2. 개념 비교: 상단 비교 축 표(요약·레벨·선수 개념 우선, 커리큘럼 `contrasts`가 있으면 표시), 섹션 아코디언, sticky 헤더 1개. `contrasts` 필드는 이 Task에서 Import 계약까지만 추가하고, 내용 작성은 콘텐츠 웨이브에서 한다.
  3. 북마크: 빈 상태 CTA, 행 메타(마지막 읽은 날짜·노트 유무).
  4. 가져오기: eyebrow 문구 교체.
- **완료 기준**: 검색 첫 화면에 유형 그룹 표시, 비교 화면 첫 화면에 비교 축 표.

### T21 단답 `answerSpec` 구조화 (M, 선택)

- **착수 조건**: T02와 T04 이후에도 T20 리포트에서 단답 오판정 의심이 남을 때만 진행한다.
- **작업**: 설계서 3.3/3.5의 `answerSpec`(`TERM`, `NUMERIC_WITH_UNIT`, `ORDERED_TERMS`)을 추가하고, enum `AnswerMatchKind`에 매칭 정책을 둔다. `acceptedAnswers`와 하위 호환을 유지한다.

### T22 시뮬레이션 키트 v2 기반 (L)

- **설계**: 설계서 3.4.
- **범위**: `frontend/src/lib/learning-visualization.ts`(v2 Zod union), `frontend/src/components/visualization/`(→ `viz/models`, `viz/renderers`, `viz/contracts`), 백엔드 `LearningVisualizationValidator`, `contracts/learning-visualization-cases.json`, `docs/learning-visualization.md`.
- **작업**
  1. `version: 2` 공통 스키마(`family`, `preset`, `params`, `checkpoint`)를 만들고 Java·TS 양쪽에서 같은 fixture로 검증한다.
  2. 패밀리 렌더러 인터페이스, 공용 컨트롤(단계 이동·슬라이더·수치 입력), 텍스트 요약, Reduced Motion, 키보드 조작.
  3. `checkpoint`(예측 → 공개) 컴포넌트. 저장하지 않는다.
  4. 지연 로딩(기존 방식)을 유지하고 v1 타입은 그대로 둔다.
- **완료 기준**: v2 정상·오류 fixture가 Java·TS 모두 통과, 빈 프리셋 1개로 렌더링·접근성 테스트.

### T23~T26 시각화 파일럿 (M × 4)

| Task | 패밀리·프리셋 | 대상 개념 | 핵심 조작 | 정확성 테스트 |
|---|---|---|---|---|
| T23 | `timeline` · `cpu-scheduling` | OS 스케줄링 FCFS·SJF·RR·우선순위 | 작업 burst 편집, 퀀텀 슬라이더, 정책 토글 | 평균 대기·응답 시간을 교과서 예제와 대조 |
| T24 | `bits-memory` · `twos-complement` | CA 데이터 표현(8비트 오버플로) | 비트 클릭, 값 입력, 덧셈 오버플로 | -128~127 전수 왕복 변환 |
| T25 | `structure` · `dp-table` | DSA 0/1 배낭, 초기화와 계산 순서 | 순방향·역방향 갱신 비교, 읽는 칸 강조 | 작은 입력 전수 비교(2D DP 기준값) |
| T26 | `compare` · `isolation-levels` | DB 격리 수준 | READ COMMITTED vs REPEATABLE READ 동시 재생 | PostgreSQL 문서의 관측 허용표와 대조 |

- **공통 작업**: 해당 개념에서 같은 내용을 반복하는 ASCII 블록을 삭제하고 텍스트 요약을 남긴다. 커리큘럼 `visualization` 값을 갱신한다. 체크포인트 질문을 1개씩 넣는다.
- **완료 기준**: 모델 단위 테스트, 1280/1440 × light/dark 스크린샷, 키보드만으로 모든 조작 가능.

### T27 시각화 확산 (L, 영역별 PR)

- 순서: OS(ASCII 83) → CA(72) → DB 격리·락(41) → Spring(39: `sequence`로 MVC 흐름·`@Transactional` 프록시, `state-machine`으로 JPA 엔티티 생명주기) → DSA(도식 신설).
- 영역마다 T20 리포트의 "시각자료 없음·ASCII 도식" 수치를 목표치와 함께 PR에 기록한다.

### T28 문체 기준 확정 (S, 결정 D1)

- `content/AGENTS.md` §3에 정본 문체를 명시하고, T20 리포트에 문체 혼용 경고를 켠다. 일괄 변환은 하지 않고 재집필 웨이브에서 함께 바꾼다.

### T29~T36 콘텐츠 웨이브

영역 하나 = Task 하나이고, 주제 단위로 PR을 나눈다. 공통 완료 기준은 다음과 같다.
- T20 리포트에서 영역 등급 C → B 이상
- 얇은 개념 0
- CS 영역 개념에 "Java·Spring에서 보이는 곳" 절(해당하는 경우)
- 서술·시나리오 문항 rubric 보유
- 정본 bootstrap 멱등성 통과

| Task | 영역 | 범위 | 규모 | 비고 |
|---|---|---|:-:|---|
| T29 | Spring/JPA 확장 | 37 → 약 90개념. JPA 심화(영속성 컨텍스트·flush·지연 로딩·fetch join+페이징·batch size·OSIV·락/`@Version`), 트랜잭션 전파·격리, Boot 자동 구성, `@Async`·이벤트, `RestClient` 타임아웃, 가상 스레드 | L | 결정 D3. 커리큘럼 YAML 먼저 승인 |
| T30 | 네트워크·HTTP 재집필 | 얇은 개념 120/127, 문체 혼용 | L | 15개 주제 PR 분할 |
| T31 | 자료구조·알고리즘 재집필 | 얇은 개념 72/84, Java 구현 코드 추가, 해설 보강(342개 120자 미만) | L | T25와 연계 |
| T32 | 운영체제 보강 | 얇은 개념 46/97, 코드 0 → Java 연결 | L | T23과 연계 |
| T33 | 컴퓨터 구조 보강 | 얇은 개념 28/61, 시각자료 없음 41 | M | T24와 연계 |
| T34 | 소규모 6개 영역 | 캐시·메시징·인프라·성능·분산·시스템 디자인: 서술 해설 보강(성능 49자·시스템 디자인 55자 중앙값), rubric, 코드 예제 | M | |
| T35 | 객관식 길이 단서 | 1,357문항 중 정답에만 조건이 몰린 문항부터(T20 리포트 순위) | L | 지속 작업 |
| T36 | Java 문항 유형 다변화 | 객관식 89% → 서술·단답·코드 출력형 보강 | M | F02 이후 코드 출력형 |

---

## 5. 기능 백로그 (구체화 시점에 Task로 승격)

| ID | 기능 | 구체화 시점 | 의존 |
|---|---|---|---|
| F01 | 문항 이상 신고(풀이·결과 화면) → 품질 리포트 합류 | T17 이후 | T20 |
| F02 | 코드 출력 예측형 문항 `CODE_OUTPUT` | T21 이후 | 채점 전략 |
| F03 | 모의 면접 모드(꼬리 질문 체인, 타이머, rubric 비교) | T17 이후 | T16 |
| F04 | 학습 경로 지도(선수 관계 그래프) | T11 이후 | 커리큘럼 prerequisite |
| F05 | AI 서술 피드백(rubric 기준 누락 제안) | T16 이후 | D4 |
| F06 | AI 문항 초안 → 검수 큐 | T20 이후 | D4 |
| F07 | 문제 세트 서버 저장 | T15 이후 | D5 |
| F08 | 본문 하이라이트·주석 | T12 이후 | 노트 드로어 |
| F09 | 키보드 학습 모드(`J/K/N/Q/?`) | T12·T15 이후 | |
| F10 | 오답·노트·rubric 내보내기(Markdown/Anki CSV) | T18 이후 | |
| F11 | 개념 단위 간격 반복 | T18 이후 | V1 규칙 확장 승인 |
| F12 | 신규 영역(테스트, Linux·셸, 코딩 테스트 Java 패턴) | T29 이후 | D3 |
