import { z } from 'zod'

const plainText = (max: number) => z.string().min(1).max(max)
  .refine((value) => value.trim().length > 0 && !/[<>\u0000-\u001f]|javascript:|data:/i.test(value), '일반 텍스트만 사용할 수 있습니다.')

export const vizToneSchema = z.enum(['neutral', 'primary', 'success', 'warning', 'danger'])
export type VizTone = z.infer<typeof vizToneSchema>

const checkpointSchema = z.object({
  prompt: plainText(240),
  answer: plainText(400),
}).strict()

const v2Base = {
  version: z.literal(2),
  title: plainText(100),
  description: plainText(600),
  checkpoint: checkpointSchema.optional(),
}

export const cpuPolicySchema = z.enum(['FCFS', 'SJF', 'RR', 'PRIORITY'])
export type CpuPolicy = z.infer<typeof cpuPolicySchema>

const cpuSchedulingSchema = z.object({
  ...v2Base,
  family: z.literal('timeline'),
  preset: z.literal('cpu-scheduling'),
  params: z.object({
    policies: z.array(cpuPolicySchema).min(1).max(4),
    defaultPolicy: cpuPolicySchema.optional(),
    quantum: z.object({
      default: z.number().int().min(1).max(50),
      min: z.number().int().min(1).max(50),
      max: z.number().int().min(1).max(50),
    }).strict().refine((q) => q.min <= q.default && q.default <= q.max),
    jobs: z.array(z.object({
      id: plainText(8),
      burst: z.number().int().min(1).max(50),
      arrival: z.number().int().min(0).max(50).optional(),
      priority: z.number().int().min(1).max(10).optional(),
    }).strict()).min(2).max(6),
  }).strict().refine((p) => !p.defaultPolicy || p.policies.includes(p.defaultPolicy)),
}).strict()

const twosComplementSchema = z.object({
  ...v2Base,
  family: z.literal('bits-memory'),
  preset: z.literal('twos-complement'),
  params: z.object({
    bits: z.literal(8),
    initialA: z.number().int().min(-128).max(127),
    initialB: z.number().int().min(-128).max(127).optional(),
  }).strict(),
}).strict()

const binaryHexWidthSchema = z.union([z.literal(8), z.literal(16)])
export type BinaryHexWidth = z.infer<typeof binaryHexWidthSchema>

const binaryHexSchema = z.object({
  ...v2Base,
  family: z.literal('bits-memory'),
  preset: z.literal('binary-hex'),
  params: z.object({
    width: binaryHexWidthSchema,
    initialValue: z.number().int().min(0).max(65535),
    presets: z.array(z.object({
      label: plainText(24),
      value: z.number().int().min(0).max(65535),
      width: binaryHexWidthSchema.optional(),
    }).strict()).min(1).max(4).optional(),
  }).strict().refine((p) => {
    const maxVal = p.width === 8 ? 255 : 65535
    if (p.initialValue > maxVal) return false
    if (p.presets) {
      return p.presets.every((preset) => {
        const w = preset.width ?? p.width
        return preset.value <= (w === 8 ? 255 : 65535)
      })
    }
    return true
  }),
}).strict()

const hexValueString = z.string().regex(/^[0-9A-Fa-f]{4}(?:[0-9A-Fa-f]{4})?$/, '4자리 또는 8자리 16진수만 허용합니다.')

const endiannessSchema = z.object({
  ...v2Base,
  family: z.literal('bits-memory'),
  preset: z.literal('endianness'),
  params: z.object({
    valueHex: hexValueString,
    baseAddress: z.number().int().min(0).max(65535).optional(),
    presets: z.array(z.object({
      label: plainText(24),
      valueHex: hexValueString,
    }).strict()).min(1).max(4).optional(),
  }).strict(),
}).strict()

export const cachePolicySchema = z.enum(['LRU', 'FIFO', 'LFU'])
export type CachePolicy = z.infer<typeof cachePolicySchema>

const cacheEvictionSchema = z.object({
  ...v2Base,
  family: z.literal('structure'),
  preset: z.literal('cache-eviction'),
  params: z.object({
    capacity: z.number().int().min(2).max(6),
    policies: z.array(cachePolicySchema).min(1).max(3),
    defaultPolicy: cachePolicySchema.optional(),
    sequence: z.array(plainText(8)).min(3).max(16),
  }).strict().refine((p) => !p.defaultPolicy || p.policies.includes(p.defaultPolicy)),
}).strict()

const dpTableSchema = z.object({
  ...v2Base,
  family: z.literal('structure'),
  preset: z.literal('dp-table'),
  params: z.object({
    capacity: z.number().int().min(1).max(12),
    items: z.array(z.object({
      name: plainText(16),
      weight: z.number().int().min(1).max(12),
      value: z.number().int().min(1).max(99),
    }).strict()).min(2).max(5),
  }).strict(),
}).strict()

export const isolationScenarioSchema = z.enum(['non-repeatable-read', 'phantom-read', 'lost-update'])
export type IsolationScenario = z.infer<typeof isolationScenarioSchema>

export const isolationLevelSchema = z.enum(['READ_COMMITTED', 'REPEATABLE_READ', 'SERIALIZABLE'])
export type IsolationLevel = z.infer<typeof isolationLevelSchema>

const isolationLevelsSchema = z.object({
  ...v2Base,
  family: z.literal('compare'),
  preset: z.literal('isolation-levels'),
  params: z.object({
    scenario: isolationScenarioSchema,
    levels: z.array(isolationLevelSchema).length(2),
  }).strict(),
}).strict()

const sequenceStepKindSchema = z.enum(['request', 'response', 'async', 'self'])
export type SequenceStepKind = z.infer<typeof sequenceStepKindSchema>

const sequenceDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('sequence'),
  params: z.object({
    participants: z.array(z.object({
      id: plainText(16),
      label: plainText(28),
      role: plainText(24).optional(),
      tone: vizToneSchema.optional(),
    }).strict()).min(2).max(6),
    steps: z.array(z.object({
      from: plainText(16),
      to: plainText(16),
      label: plainText(48),
      detail: plainText(140).optional(),
      kind: sequenceStepKindSchema.optional(),
      tone: vizToneSchema.optional(),
    }).strict()).min(2).max(12),
  }).strict().refine((p) => {
    const ids = new Set(p.participants.map((item) => item.id))
    if (ids.size !== p.participants.length) return false
    return p.steps.every((step) => ids.has(step.from) && ids.has(step.to))
  }),
}).strict()

const architectureDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('architecture'),
  params: z.object({
    layers: z.array(z.object({
      id: plainText(16),
      title: plainText(40),
      subtitle: plainText(60).optional(),
      tone: vizToneSchema.optional(),
      nodes: z.array(z.object({
        id: plainText(16),
        label: plainText(36),
        detail: plainText(80).optional(),
        badge: plainText(20).optional(),
        tone: vizToneSchema.optional(),
      }).strict()).min(1).max(6),
    }).strict()).min(2).max(6),
    flows: z.array(z.object({
      from: plainText(16),
      to: plainText(16),
      label: plainText(40).optional(),
      tone: vizToneSchema.optional(),
    }).strict()).max(8).optional(),
  }).strict().refine((p) => {
    const layerIds = new Set<string>()
    const nodeIds = new Set<string>()
    for (const layer of p.layers) {
      if (layerIds.has(layer.id)) return false
      layerIds.add(layer.id)
      for (const node of layer.nodes) {
        if (nodeIds.has(node.id)) return false
        nodeIds.add(node.id)
      }
    }
    const allIds = new Set([...layerIds, ...nodeIds])
    return (p.flows ?? []).every((flow) => allIds.has(flow.from) && allIds.has(flow.to))
  }),
}).strict()

const stateMachineDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('state-machine'),
  params: z.object({
    states: z.array(z.object({
      id: plainText(16),
      label: plainText(28),
      description: plainText(120).optional(),
      initial: z.boolean().optional(),
      terminal: z.boolean().optional(),
      tone: vizToneSchema.optional(),
    }).strict()).min(2).max(8),
    transitions: z.array(z.object({
      from: plainText(16),
      to: plainText(16),
      trigger: plainText(40),
      detail: plainText(120).optional(),
      tone: vizToneSchema.optional(),
    }).strict()).min(1).max(14),
  }).strict().refine((p) => {
    const ids = new Set(p.states.map((s) => s.id))
    if (ids.size !== p.states.length) return false
    return p.transitions.every((t) => ids.has(t.from) && ids.has(t.to))
  }),
}).strict()

const flowDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('flow'),
  params: z.object({
    direction: z.enum(['horizontal', 'vertical']).optional(),
    steps: z.array(z.object({
      id: plainText(16),
      label: plainText(36),
      detail: plainText(100).optional(),
      badge: plainText(24).optional(),
      tone: vizToneSchema.optional(),
      branches: z.array(z.object({
        label: plainText(32),
        condition: plainText(32).optional(),
        detail: plainText(80).optional(),
        tone: vizToneSchema.optional(),
      }).strict()).min(1).max(3).optional(),
    }).strict()).min(2).max(8),
  }).strict().refine((p) => new Set(p.steps.map((s) => s.id)).size === p.steps.length),
}).strict()

const memoryLayoutDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('memory-layout'),
  params: z.object({
    rows: z.array(z.object({
      label: plainText(32),
      annotation: plainText(48).optional(),
      cells: z.array(z.object({
        value: plainText(16),
        sublabel: plainText(20).optional(),
        span: z.number().int().min(1).max(8).optional(),
        tone: vizToneSchema.optional(),
      }).strict()).min(1).max(16),
      groups: z.array(z.object({
        label: plainText(24),
        start: z.number().int().min(0).max(15),
        span: z.number().int().min(1).max(16),
        tone: vizToneSchema.optional(),
      }).strict()).min(1).max(8).optional(),
    }).strict()).min(1).max(6),
  }).strict().refine((p) => p.rows.every((row) =>
    (row.groups ?? []).every((g) => g.start + g.span <= row.cells.length))),
}).strict()

const compareGridDiagramSchema = z.object({
  ...v2Base,
  family: z.literal('diagram'),
  preset: z.literal('compare-grid'),
  params: z.object({
    columns: z.array(z.object({
      title: plainText(36),
      badge: plainText(24).optional(),
      tone: vizToneSchema.optional(),
      summary: plainText(120).optional(),
      items: z.array(z.object({
        label: plainText(32),
        value: plainText(100),
        tone: vizToneSchema.optional(),
      }).strict()).min(1).max(6),
    }).strict()).min(2).max(3),
  }).strict(),
}).strict()

export const simulationV2Schema = z.union([
  cpuSchedulingSchema,
  twosComplementSchema,
  binaryHexSchema,
  endiannessSchema,
  cacheEvictionSchema,
  dpTableSchema,
  isolationLevelsSchema,
  sequenceDiagramSchema,
  architectureDiagramSchema,
  stateMachineDiagramSchema,
  flowDiagramSchema,
  memoryLayoutDiagramSchema,
  compareGridDiagramSchema,
])

export type SimulationV2 = z.infer<typeof simulationV2Schema>
export type SimulationCheckpoint = z.infer<typeof checkpointSchema>
export type CpuSchedulingV2 = z.infer<typeof cpuSchedulingSchema>
export type TwosComplementV2 = z.infer<typeof twosComplementSchema>
export type BinaryHexV2 = z.infer<typeof binaryHexSchema>
export type EndiannessV2 = z.infer<typeof endiannessSchema>
export type CacheEvictionV2 = z.infer<typeof cacheEvictionSchema>
export type DpTableV2 = z.infer<typeof dpTableSchema>
export type IsolationLevelsV2 = z.infer<typeof isolationLevelsSchema>
export type SequenceDiagramV2 = z.infer<typeof sequenceDiagramSchema>
export type ArchitectureDiagramV2 = z.infer<typeof architectureDiagramSchema>
export type StateMachineDiagramV2 = z.infer<typeof stateMachineDiagramSchema>
export type FlowDiagramV2 = z.infer<typeof flowDiagramSchema>
export type MemoryLayoutDiagramV2 = z.infer<typeof memoryLayoutDiagramSchema>
export type CompareGridDiagramV2 = z.infer<typeof compareGridDiagramSchema>
