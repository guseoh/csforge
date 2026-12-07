import { z } from 'zod'
import type { PublicConcept } from '../lib/public-api'

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
const level = z.number().int().min(1).max(3)
const text = z.string()
const nullableText = text.nullable()
const navigation = z.object({ id, title: text, level })

// Pick only the public REST contract, including nested values, before data reaches HTML.
export const publicSnapshot: z.ZodType<PublicConcept> = z.object({
  ...navigation.shape,
  contentKey: text, slug: text, summary: nullableText, contentMarkdown: text,
  area: z.object({ id, slug: text, name: text }),
  topic: z.object({ id, slug: text, title: text }),
  references: z.array(z.object({
    id, url: text, title: text, type: z.enum(['OFFICIAL', 'KOREAN_BLOG', 'COMPANY_TECH_BLOG', 'BOOK', 'PAPER', 'COURSE', 'OTHER']),
    language: nullableText, depth: nullableText, recommendation: nullableText,
    displayOrder: z.number().int(), relationNote: nullableText,
  })),
  previous: navigation.nullable(), next: navigation.nullable(), relatedConcepts: z.array(navigation),
})

export type ReaderPilot = { mode: 'prefetch' | 'ssr'; id: number }
export const pilotState = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('prefetch'), id }),
  z.object({ mode: z.literal('ssr'), id, snapshot: publicSnapshot }),
])
