import { matches } from './answers'
import { move } from '../core/game'
import type { Poset } from '../core/poset'
import type { Question, Setup, Solution, Division, Format } from './types'

export type Reason = 'time' | 'lives' | 'stop' | 'shortage' | 'cancel'
export interface Entry {
  question: Question
  solution?: Solution
  answer: string | null
  result: 'correct' | 'wrong' | 'skip' | 'stop' | 'time'
  elapsed: number
  wait: number
  trials: number
  hints: number
  changes: number
  delta: number
}
export interface Session {
  id: string
  device: string
  created: string
  settings: Setup
  versions: Record<string, number>
  score: number
  lives: number
  level: number
  combo: number
  correct: number
  remaining: number
  entries: Entry[]
  reason?: Reason
  error?: string
  finalWait?: number
}

export const multipliers: Record<Format, number> = {
  judge: 1,
  best: 1.5,
  all: 2,
  sg: 2,
  sum: 2,
  piles: 2.5,
  completion: 1,
}
export function start(settings: Setup, device: string): Session {
  const rush = settings.mode === 'Rush' && settings.rush
  const b = rush ? { ...settings.balance, seconds: rush.seconds, lives: rush.lives } : settings.balance
  return {
    id: crypto.randomUUID(),
    created: new Date().toISOString(),
    device,
    settings: structuredClone({ ...settings, balance: b }),
    versions: { generator: 3, difficulty: 3, rules: 1, scoring: 2 },
    score: 0,
    lives: b.lives,
    level: b.initial,
    combo: 0,
    correct: 0,
    remaining: b.seconds * 1000,
    entries: [],
  }
}

export function clock(session: Session, shown: number, now: number) {
  return session.settings.mode === 'Rush'
    ? Math.max(0, session.remaining - Math.max(0, now - shown))
    : Infinity
}

type Attempt = Pick<Entry, 'question' | 'wait' | 'trials' | 'hints' | 'changes' | 'answer'> & {
  shown: number
  now: number
  stop: boolean
}
export function record(s: Session, a: Attempt, solution?: Solution): Session {
  if (s.reason) return s
  const { balance: b, mode } = s.settings
  const remaining = clock(s, a.shown, a.now)
  const practice = mode === 'Practice'
  const expired = remaining === 0
  const answer = expired || a.stop ? null : a.answer
  if (answer !== null && !solution) throw new Error('未検証の解答')
  const result = expired
    ? 'time'
    : a.stop
      ? 'stop'
      : answer === null
        ? 'skip'
        : matches(a.question, answer, solution!.answers)
          ? 'correct'
          : 'wrong'
  const right = result === 'correct'
  const miss = result === 'wrong' || result === 'skip'
  const multiplier = multipliers[a.question.format]
  const delta = right
    ? Math.round(b.base * s.level * multiplier * (1 + (b.bonus / 100) * Math.min(s.combo, b.cap)))
    : result === 'wrong'
      ? -Math.round(b.penalty * s.level * multiplier)
      : 0
  const unlimited = mode === 'Rush' && b.lives === 0
  const lives = s.lives - Number(!practice && !unlimited && miss)
  const correct = s.correct + Number(right)
  const combo = right ? s.combo + 1 : 0
  let level = s.level
  if (mode === 'Rush' && !s.settings.rush?.fixed && right && correct % 3 === 0) level++
  if (mode === 'Survival' && right && correct % b.interval === 0) level++
  if (practice) {
    if (right && combo % b.interval === 0) level++
    if (result === 'wrong') level--
  }
  const entry: Entry = {
    question: a.question,
    answer,
    result,
    delta,
    elapsed: expired ? s.remaining : Math.max(0, a.now - a.shown),
    wait: a.wait,
    trials: a.trials,
    hints: a.hints,
    changes: a.changes,
    ...(solution ? { solution } : {}),
  }
  const reason = expired ? 'time' : a.stop ? 'stop' : !unlimited && lives === 0 ? 'lives' : undefined
  return {
    ...s,
    lives,
    level: Math.min(5, Math.max(1, level)),
    combo,
    correct,
    score: s.score + delta,
    remaining: mode === 'Rush' ? remaining : s.remaining,
    entries: [...s.entries, entry],
    ...(reason ? { reason } : {}),
  }
}

export function trial(division: Division, game: Poset, history: readonly bigint[], id: string) {
  if (division !== 'Analysis') throw new Error('仮想着手は検討あり部門のみ')
  const step = move(game, history.at(-1) ?? game.all, id)
  return step.kind === 'poison' ? null : [...history, step.remaining]
}
