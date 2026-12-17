import { Poset } from '../core/poset'
import { valid, numeric } from './answers'
import type { Challenge } from './catalog'
import type { Division } from './types'
import { validateTree, type Tree } from './manual'

export type Progress = {
  schema: 1
  id: string
  version: number
  division: Division
  status: '挑戦中' | '自力クリア' | '解答閲覧済み'
  elapsed: number
  answer: string
  workspace?: Tree | undefined
  virtual: boolean
  attempts: { elapsed: number; answer: string | null; correct: boolean }[]
}
export function progressKey(q: Challenge, d: Division) {
  return ['playground.challenge', q.id, q.version, d].join('.')
}
export function fresh(q: Challenge, division: Division): Progress {
  return {
    schema: 1,
    id: q.id,
    version: q.version,
    division,
    status: '挑戦中',
    elapsed: 0,
    answer: '',
    virtual: false,
    attempts: [],
  }
}
export function loadProgress(q: Challenge, d: Division): Progress | null {
  const raw = localStorage.getItem(progressKey(q, d))
  if (raw === null) return null
  if (raw.length > 2_000_000) throw Error('保存容量の上限です')
  const s: Progress = JSON.parse(raw)
  const partial =
    numeric(q.format) &&
    typeof s.answer === 'string' &&
    s.answer.split(',').length === (q.variants[0]!.board.piles?.length ?? 1) &&
    s.answer.split(',').every((x) => /^\d{0,3}$/.test(x))
  if (
    s.schema !== 1 ||
    s.id !== q.id ||
    s.version !== q.version ||
    s.division !== d ||
    !['挑戦中', '自力クリア', '解答閲覧済み'].includes(s.status) ||
    !Number.isFinite(s.elapsed) ||
    s.elapsed < 0 ||
    typeof s.virtual !== 'boolean' ||
    typeof s.answer !== 'string' ||
    (s.answer !== '' && !partial && !valid(q, s.answer)) ||
    !Array.isArray(s.attempts) ||
    s.attempts.some(
      (a) =>
        !Number.isFinite(a.elapsed) ||
        a.elapsed < 0 ||
        a.elapsed > s.elapsed ||
        typeof a.correct !== 'boolean' ||
        (a.answer !== null && (typeof a.answer !== 'string' || !valid(q, a.answer))),
    )
  )
    throw Error('攻略記録が不正です')
  if (d === 'Mental' && (s.virtual || s.workspace)) throw Error('部門の不一致')
  if (s.virtual && !s.workspace) throw Error('探索木がありません')
  if (s.workspace) validateTree(s.workspace, new Poset(q.variants[0]!.board))
  return s
}
export function saveProgress(q: Challenge, s: Progress) {
  const raw = JSON.stringify(s)
  if (raw.length > 2_000_000) throw Error('保存容量の上限です')
  localStorage.setItem(progressKey(q, s.division), raw)
}
export function attempted(s: Progress, answer: string | null, correct: boolean): Progress {
  const reveal = answer === null
  const status =
    s.status === '挑戦中' ? (reveal ? '解答閲覧済み' : correct ? '自力クリア' : '挑戦中') : s.status
  return { ...s, status, attempts: [...s.attempts, { elapsed: s.elapsed, answer, correct }] }
}

// Only accumulate monotonic intervals between resume and suspend.
export class PlayTime {
  private since: number | null = null
  constructor(private total: number) {}
  resume(now: number) {
    this.since ??= now
  }
  read(now: number) {
    return this.total + (this.since === null ? 0 : Math.max(0, now - this.since))
  }
  pause(now: number) {
    this.total = this.read(now)
    this.since = null
  }
}
