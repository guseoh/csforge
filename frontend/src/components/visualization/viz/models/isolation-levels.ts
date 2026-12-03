import type { IsolationLevel, IsolationScenario } from '../contracts/v2'

export interface IsolationStep {
  step: number
  actor: 'T1' | 'T2'
  sql: string
  outcomes: Record<IsolationLevel, string>
}

export interface IsolationScenarioSpec {
  scenario: IsolationScenario
  label: string
  summary: string
  steps: IsolationStep[]
  anomalyOccurred: Record<IsolationLevel, boolean>
  verdict: Record<IsolationLevel, string>
}

const SCENARIOS: Record<IsolationScenario, IsolationScenarioSpec> = {
  'non-repeatable-read': {
    scenario: 'non-repeatable-read',
    label: '반복 불가능 읽기 (Non-repeatable Read)',
    summary: 'T1이 같은 행을 두 번 읽는 사이에 T2가 값을 수정·커밋합니다.',
    steps: [
      {
        step: 1,
        actor: 'T1',
        sql: 'BEGIN; SELECT balance FROM account WHERE id = 1;',
        outcomes: {
          READ_COMMITTED: '1000 조회 (문장 스냅샷)',
          REPEATABLE_READ: '1000 조회 (트랜잭션 스냅샷 고정)',
          SERIALIZABLE: '1000 조회 (스냅샷 + SIREAD 락)',
        },
      },
      {
        step: 2,
        actor: 'T2',
        sql: 'BEGIN; UPDATE account SET balance = 500 WHERE id = 1; COMMIT;',
        outcomes: {
          READ_COMMITTED: '커밋 완료 (최신 버전 balance=500)',
          REPEATABLE_READ: '커밋 완료 (새 버전 생성, T1 스냅샷 유지)',
          SERIALIZABLE: '커밋 완료 (새 버전 생성, T1 스냅샷 유지)',
        },
      },
      {
        step: 3,
        actor: 'T1',
        sql: 'SELECT balance FROM account WHERE id = 1; COMMIT;',
        outcomes: {
          READ_COMMITTED: '500 조회 — 같은 트랜잭션에서 값이 바뀜 (발생)',
          REPEATABLE_READ: '1000 조회 — 첫 스냅샷 일관 유지 (방지)',
          SERIALIZABLE: '1000 조회 — 첫 스냅샷 일관 유지 (방지)',
        },
      },
    ],
    anomalyOccurred: {
      READ_COMMITTED: true,
      REPEATABLE_READ: false,
      SERIALIZABLE: false,
    },
    verdict: {
      READ_COMMITTED: '문장마다 새 스냅샷을 잡으므로 Non-repeatable Read가 발생합니다.',
      REPEATABLE_READ: '트랜잭션 첫 쿼리 시점 스냅샷을 유지해 방지합니다.',
      SERIALIZABLE: '스냅샷 격리 + 직렬화 검증으로 방지합니다.',
    },
  },
  'phantom-read': {
    scenario: 'phantom-read',
    label: '유령 읽기 (Phantom Read)',
    summary: 'T1이 범위 조건으로 집계하는 사이에 T2가 새 행을 삽입·커밋합니다.',
    steps: [
      {
        step: 1,
        actor: 'T1',
        sql: "BEGIN; SELECT count(*) FROM orders WHERE status = 'OPEN';",
        outcomes: {
          READ_COMMITTED: '3건 조회',
          REPEATABLE_READ: '3건 조회 (트랜잭션 스냅샷 고정)',
          SERIALIZABLE: '3건 조회 (범위 SIREAD 락)',
        },
      },
      {
        step: 2,
        actor: 'T2',
        sql: "BEGIN; INSERT INTO orders(status) VALUES ('OPEN'); COMMIT;",
        outcomes: {
          READ_COMMITTED: '신규 행 커밋 완료',
          REPEATABLE_READ: '신규 행 커밋 완료 (T1 스냅샷에는 미노출)',
          SERIALIZABLE: '신규 행 커밋 완료',
        },
      },
      {
        step: 3,
        actor: 'T1',
        sql: "SELECT count(*) FROM orders WHERE status = 'OPEN'; COMMIT;",
        outcomes: {
          READ_COMMITTED: '4건 조회 — 없던 행이 나타남 (발생)',
          REPEATABLE_READ: '3건 조회 — PostgreSQL MVCC는 Phantom Read도 방지',
          SERIALIZABLE: '3건 조회 — 직렬화 보장으로 방지',
        },
      },
    ],
    anomalyOccurred: {
      READ_COMMITTED: true,
      REPEATABLE_READ: false,
      SERIALIZABLE: false,
    },
    verdict: {
      READ_COMMITTED: '문장별 스냅샷이므로 커밋된 신규 행이 즉시 보입니다.',
      REPEATABLE_READ: 'PostgreSQL MVCC 스냅샷 격리는 SQL 표준보다 강해 Phantom Read를 허용하지 않습니다.',
      SERIALIZABLE: 'Phantom Read와 쓰기 스큐까지 차단합니다.',
    },
  },
  'lost-update': {
    scenario: 'lost-update',
    label: '갱신 손실 (Lost Update)',
    summary: 'T1과 T2가 같은 행을 읽은 뒤 각각 수정하려 합니다.',
    steps: [
      {
        step: 1,
        actor: 'T1',
        sql: 'BEGIN; SELECT stock FROM item WHERE id = 1;',
        outcomes: {
          READ_COMMITTED: 'stock=10 조회',
          REPEATABLE_READ: 'stock=10 조회 (스냅샷 고정)',
          SERIALIZABLE: 'stock=10 조회 (스냅샷 고정)',
        },
      },
      {
        step: 2,
        actor: 'T2',
        sql: 'BEGIN; UPDATE item SET stock = 9 WHERE id = 1; COMMIT;',
        outcomes: {
          READ_COMMITTED: 'stock=9 커밋 완료',
          REPEATABLE_READ: 'stock=9 커밋 완료',
          SERIALIZABLE: 'stock=9 커밋 완료',
        },
      },
      {
        step: 3,
        actor: 'T1',
        sql: 'UPDATE item SET stock = 8 WHERE id = 1; COMMIT;',
        outcomes: {
          READ_COMMITTED: '최신 버전(9)을 다시 읽어 8로 덮어씀 (애플리케이션 계산값 기준 갱신 손실 위험)',
          REPEATABLE_READ: 'ERROR 40001: could not serialize access due to concurrent update (롤백 후 재시도 필요)',
          SERIALIZABLE: 'ERROR 40001: could not serialize access due to concurrent update (롤백 후 재시도 필요)',
        },
      },
    ],
    anomalyOccurred: {
      READ_COMMITTED: true,
      REPEATABLE_READ: false,
      SERIALIZABLE: false,
    },
    verdict: {
      READ_COMMITTED: '먼저 읽은 값 기반 갱신은 덮어쓰기(Lost Update) 위험이 있어 SELECT FOR UPDATE나 낙관적 락이 필요합니다.',
      REPEATABLE_READ: 'PostgreSQL은 동시 수정 충돌 시 40001 직렬화 오류로 중단해 갱신 손실을 막습니다.',
      SERIALIZABLE: '동시 수정 충돌 및 쓰기 스큐를 40001 오류로 차단합니다.',
    },
  },
}

export const ISOLATION_LEVEL_LABELS: Record<IsolationLevel, string> = {
  READ_COMMITTED: 'READ COMMITTED',
  REPEATABLE_READ: 'REPEATABLE READ',
  SERIALIZABLE: 'SERIALIZABLE',
}

export function getIsolationScenario(scenario: IsolationScenario): IsolationScenarioSpec {
  return SCENARIOS[scenario]
}
