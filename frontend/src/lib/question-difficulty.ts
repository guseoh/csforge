export type QuestionDifficulty = 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3' | 'LEVEL_4' | 'LEVEL_5'

export interface DifficultyOption {
  value: QuestionDifficulty
  label: string
  shortLabel: string
  rank: number
}

export const QUESTION_DIFFICULTIES: readonly DifficultyOption[] = [
  { value: 'LEVEL_1', label: 'Lv.1 입문', shortLabel: '입문', rank: 1 },
  { value: 'LEVEL_2', label: 'Lv.2 기본', shortLabel: '기본', rank: 2 },
  { value: 'LEVEL_3', label: 'Lv.3 응용', shortLabel: '응용', rank: 3 },
  { value: 'LEVEL_4', label: 'Lv.4 심화', shortLabel: '심화', rank: 4 },
  { value: 'LEVEL_5', label: 'Lv.5 실전', shortLabel: '실전', rank: 5 },
]

export const DIFFICULTY_PRESETS: readonly { id: string; label: string; values: readonly QuestionDifficulty[] }[] = [
  { id: 'beginner', label: '입문 (Lv.1~2)', values: ['LEVEL_1', 'LEVEL_2'] },
  { id: 'standard', label: '표준 (Lv.3)', values: ['LEVEL_3'] },
  { id: 'advanced', label: '심화 (Lv.4~5)', values: ['LEVEL_4', 'LEVEL_5'] },
]

const LEGACY_MAP: Record<string, QuestionDifficulty> = {
  LEVEL_1: 'LEVEL_1',
  LEVEL_2: 'LEVEL_2',
  LEVEL_3: 'LEVEL_3',
  LEVEL_4: 'LEVEL_4',
  LEVEL_5: 'LEVEL_5',
  EASY: 'LEVEL_2',
  MEDIUM: 'LEVEL_3',
  HARD: 'LEVEL_5',
}

const LABEL_MAP: Record<QuestionDifficulty, string> = {
  LEVEL_1: 'Lv.1 입문',
  LEVEL_2: 'Lv.2 기본',
  LEVEL_3: 'Lv.3 응용',
  LEVEL_4: 'Lv.4 심화',
  LEVEL_5: 'Lv.5 실전',
}

export function normalizeQuestionDifficulty(raw: unknown): QuestionDifficulty | null {
  if (typeof raw !== 'string') return null
  return LEGACY_MAP[raw.trim().toUpperCase()] ?? null
}

export function formatQuestionDifficulty(difficulty: string): string {
  const normalized = normalizeQuestionDifficulty(difficulty)
  return normalized ? LABEL_MAP[normalized] : difficulty
}
