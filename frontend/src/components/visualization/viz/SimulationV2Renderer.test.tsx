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

  it('renders interactive binary-hex simulator with nibbles and interpretation cards', () => {
    const source = JSON.stringify({
      version: 2,
      family: 'bits-memory',
      preset: 'binary-hex',
      title: '2진수와 16진수 변환',
      description: '4비트 묶음과 16진수 자릿값 대응을 확인한다.',
      params: {
        width: 8,
        initialValue: 0xa7,
        presets: [{ label: '0xA7', value: 0xa7 }, { label: '0xFF', value: 0xff }],
      },
    })
    const html = renderToStaticMarkup(<LearningVisualization source={source} />)
    expect(html).toContain('data-sim-preset="binary-hex"')
    expect(html).toContain('0xA7')
    expect(html).toContain('167')
    expect(html).toContain('-89')
    expect(html).toContain('8-bit (1 byte)')
    expect(html).toContain('16-bit (2 byte)')
  })

  it('renders endianness and cache-eviction simulators cleanly', () => {
    const endianSource = JSON.stringify({
      version: 2,
      family: 'bits-memory',
      preset: 'endianness',
      title: '바이트 순서 비교',
      description: 'Big-Endian과 Little-Endian의 주소 배치를 비교한다.',
      params: { valueHex: '12345678', baseAddress: 1000 },
    })
    const endianHtml = renderToStaticMarkup(<LearningVisualization source={endianSource} />)
    expect(endianHtml).toContain('data-sim-preset="endianness"')
    expect(endianHtml).toContain('Big-Endian')
    expect(endianHtml).toContain('Little-Endian')
    expect(endianHtml).toContain('0x12')

    const cacheSource = JSON.stringify({
      version: 2,
      family: 'structure',
      preset: 'cache-eviction',
      title: '캐시 교체 시뮬레이터',
      description: 'LRU/FIFO/LFU를 단계별로 비교한다.',
      params: { capacity: 3, policies: ['LRU', 'FIFO', 'LFU'], sequence: ['A', 'B', 'C', 'A', 'D'] },
    })
    const cacheHtml = renderToStaticMarkup(<LearningVisualization source={cacheSource} />)
    expect(cacheHtml).toContain('data-sim-preset="cache-eviction"')
    expect(cacheHtml).toContain('LRU')
    expect(cacheHtml).toContain('FIFO')
    expect(cacheHtml).toContain('Cache MISS')
  })

  it('renders all 6 declarative diagram presets cleanly', () => {
    const cases = [
      {
        preset: 'sequence',
        params: {
          participants: [{ id: 'c', label: 'Client' }, { id: 's', label: 'Server' }],
          steps: [{ from: 'c', to: 's', label: '요청' }, { from: 's', to: 'c', label: '응답', kind: 'response' }],
        },
        expectText: '단계별 보기',
      },
      {
        preset: 'architecture',
        params: {
          layers: [
            { id: 'u', title: 'User Space', nodes: [{ id: 'app', label: 'App' }] },
            { id: 'k', title: 'Kernel Space', nodes: [{ id: 'os', label: 'Kernel' }] },
          ],
          flows: [{ from: 'app', to: 'os', label: 'syscall' }],
        },
        expectText: 'User Space',
      },
      {
        preset: 'state-machine',
        params: {
          states: [{ id: 'r', label: 'READY', initial: true }, { id: 'x', label: 'RUNNING' }],
          transitions: [{ from: 'r', to: 'x', trigger: 'dispatch' }],
        },
        expectText: '현재 상태: READY',
      },
      {
        preset: 'flow',
        params: {
          steps: [{ id: 'a', label: '조회', branches: [{ label: 'Hit', condition: '있음', tone: 'success' }] }, { id: 'b', label: '반환' }],
        },
        expectText: 'Hit',
      },
      {
        preset: 'memory-layout',
        params: {
          rows: [{ label: '8-bit', annotation: '0x03', cells: [{ value: '0000' }, { value: '0011' }], groups: [{ label: '1 byte', start: 0, span: 2 }] }],
        },
        expectText: '1 byte',
      },
      {
        preset: 'compare-grid',
        params: {
          columns: [
            { title: 'Process', items: [{ label: '메모리', value: '독립' }] },
            { title: 'Thread', items: [{ label: '메모리', value: '공유' }] },
          ],
        },
        expectText: 'Process',
      },
    ]

    for (const item of cases) {
      const source = JSON.stringify({
        version: 2,
        family: 'diagram',
        preset: item.preset,
        title: `${item.preset} 테스트`,
        description: '선언형 도식 테스트 설명이다.',
        params: item.params,
      })
      const html = renderToStaticMarkup(<LearningVisualization source={source} />)
      expect(html).toContain(`data-sim-preset="${item.preset}"`)
      expect(html).toContain(item.expectText)
    }
  })
})
