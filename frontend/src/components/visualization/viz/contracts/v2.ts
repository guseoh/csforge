import { z } from 'zod'

const plainText = (max: number) => z.string().min(1).max(max)
  .refine((value) => value.trim().length > 0 && !/[<>\u0000-\u001f]|javascript:|data:/i.test(value), '일반 텍스트만 사용할 수 있습니다.')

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

export const simulationV2Schema = z.union([
  cpuSchedulingSchema,
  twosComplementSchema,
  dpTableSchema,
  isolationLevelsSchema,
])

export type SimulationV2 = z.infer<typeof simulationV2Schema>
export type SimulationCheckpoint = z.infer<typeof checkpointSchema>
export type CpuSchedulingV2 = z.infer<typeof cpuSchedulingSchema>
export type TwosComplementV2 = z.infer<typeof twosComplementSchema>
export type DpTableV2 = z.infer<typeof dpTableSchema>
export type IsolationLevelsV2 = z.infer<typeof isolationLevelsSchema>
