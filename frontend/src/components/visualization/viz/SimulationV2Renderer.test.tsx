import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LearningVisualization } from '../LearningVisualization'

describe('Simulation Kit v2 renderers (T22-T26)', () => {
  it('renders CPU scheduling timeline simulator with controls, metrics, and checkpoint', () => {
    const source = JSON.stringify({
      version: 2,
      family: 'timeline',
      preset: 'cpu-scheduling',
      title: 'CPU 스케줄링 비교',
      description: '정책과 퀀텀을 바꿔 대기·응답 시간을 비교한다.',
      params: {
        policies: ['FCFS', 'SJF', 'RR', 'PRIORITY'],
        defaultPolicy: 'RR',
        quantum: { default: 10, min: 2, max: 30 },
        jobs: [{ id: 'A', burst: 30 }, { id: 'B', burst: 10 }, { id: 'C', burst: 10 }],
      },
      checkpoint: { prompt: '퀀텀을 5로 줄이면 B의 첫 응답 시간은?', answer: '5 ms' },
    })
    const html = renderToStaticMarkup(<LearningVisualization source={source} />)
    expect(html).toContain('data-sim-family="timeline"')
    expect(html).toContain('data-sim-preset="cpu-scheduling"')
    expect(html).toContain('타임 퀀텀')
    expect(html).toContain('평균 대기 시간')
    expect(html).toContain('예측 후 답 확인')
    expect(html).not.toContain('5 ms')
  })

  it('renders 8-bit two-s complement simulator with bit buttons and overflow banner', () => {
    const source = JSON.stringify({
      version: 2,
      family: 'bits-memory',
      preset: 'twos-complement',
      title: '8비트 2의 보수',
      description: '비트를 토글해 오버플로를 확인한다.',
      params: { bits: 8, initialA: 127, initialB: 1 },
    })
    const html = renderToStaticMarkup(<LearningVisualization source={source} />)
    expect(html).toContain('data-sim-preset="twos-complement"')
    expect(html.match(/class="sim-bit-cell/g)).toHaveLength(8)
    expect(html).toContain('부호 오버플로 발생')
  })

  it('renders 0/1 knapsack DP table simulator with direction toggle and step summary', () => {
    const source = JSON.stringify({
      version: 2,
      family: 'structure',
      preset: 'dp-table',
      title: '0/1 배낭 DP',
      description: '역방향과 순방향 갱신을 비교한다.',
      params: {
        capacity: 7,
        items: [{ name: 'A', weight: 3, value: 4 }, { name: 'B', weight: 4, value: 5 }],
      },
    })
    const html = renderToStaticMarkup(<LearningVisualization source={source} />)
    expect(html).toContain('data-sim-preset="dp-table"')
    expect(html).toContain('역방향')
    expect(html).toContain('순방향')
    expect(html).toContain('정해 일치')
  })

  it('renders DB isolation levels comparison with READ COMMITTED vs REPEATABLE READ', () => {
    const source = JSON.stringify({
      version: 2,
      family: 'compare',
      preset: 'isolation-levels',
      title: '격리 수준 비교',
      description: '동시 실행 결과를 비교한다.',
      params: { scenario: 'non-repeatable-read', levels: ['READ_COMMITTED', 'REPEATABLE_READ'] },
    })
    const html = renderToStaticMarkup(<LearningVisualization source={source} />)
    expect(html).toContain('data-sim-preset="isolation-levels"')
    expect(html).toContain('READ COMMITTED')
    expect(html).toContain('REPEATABLE READ')
    expect(html).toContain('이상 현상 발생')
    expect(html).toContain('방지됨')
  })
})
