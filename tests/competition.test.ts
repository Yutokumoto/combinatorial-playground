import { it, expect, vi } from 'vitest'
import { start, record, type Session } from '../src/puzzle/session'
import { competitionKey, summary, keepBest, comparison } from '../src/puzzle/records'
import { PuzzleQueue } from '../src/puzzle/client'
import { initial, presets, type Format } from '../src/puzzle/types'
import { generate } from '../src/puzzle/generator'
import { seeded } from '../src/puzzle/boards'

const rush = start(
  { ...initial, mode: 'Rush', rush: { preset: 'Blitz', ...presets.Blitz, fixed: false } },
  'test',
)
function item(format: Format) {
  const { question, solution } = generate({
    seed: 843,
    level: 1,
    mode: 'Rush',
    format,
    game: format === 'sg' ? 'chomp' : 'nim',
    weights: initial.balance.weights.Mental,
    recent: [],
  })
  const correct =
    format === 'all'
      ? JSON.stringify(solution.answers)
      : format === 'piles'
        ? solution.answers.join(',')
        : solution.answers[0]!
  const attempt = {
    question,
    stop: false,
    now: 500,
    shown: 450,
    wait: 0,
    trials: 0,
    hints: 0,
    changes: 0,
  }
  return (s: Session, answer: string | null = correct) => record(s, { ...attempt, answer }, solution)
}
const play = item('judge')
it('advances Rush on cumulative correct answers, rejects stale queued questions, caps level', async () => {
  let s = rush
  const queue = new PuzzleQueue(s)
  for (let i = 1; i <= 16; i++) {
    s = play(play(s), 'bad')
    expect(s.level).toBe(Math.min(5, 1 + Math.floor(i / 3)))
    expect(s.reason).toBeUndefined()
  }
  expect(s.combo).toBe(0)
  expect(s.lives).toBe(0)
  expect(s.score).toBeLessThan(0)
  await expect(queue.take(s)).rejects.toThrow('古い設定')
  const fixed = start(
    {
      ...initial,
      mode: 'Rush',
      rush: { preset: 'Custom', seconds: 300, lives: 0, fixed: true },
      balance: { ...initial.balance, initial: 3 },
    },
    'test',
  )
  expect(play(play(play(fixed))).level).toBe(3)
  let survival = start({ ...initial, mode: 'Survival' }, 'test')
  for (let i = 0; i < 4; i++) survival = play(survival)
  expect(survival.level).toBe(1)
  expect(play(play(survival, 'bad')).level).toBe(2)
})
it('scales points and penalties, preserves the combo cap, skips and negative scores', () => {
  for (const [f, m] of Object.entries({ judge: 1, best: 1.5, all: 2, sg: 2, sum: 2, piles: 2.5 })) {
    const answer = item(f as Format)
    expect(answer({ ...rush, combo: 90 }).score).toBe(200 * m)
    expect(answer(rush, 'bad').score).toBe(-150 * m)
    expect(answer(answer(rush), null)).toMatchObject({ score: 100 * m, combo: 0, lives: 0 })
  }
})
it('compares 10000 fair coin tosses, constant N, skips and accurate play at fixed level', () => {
  const coin = seeded(314159)
  let random = 0,
    constant = 0,
    skip = 0,
    accurate = 0
  let a = rush,
    b = rush,
    c = rush,
    d = rush
  for (let i = 0; i < 10000; i++) {
    const correct = coin(2)
    function step(s: Session, outcome: boolean | null) {
      return play({ ...rush, combo: s.combo }, outcome === null ? null : outcome ? undefined : 'wrong')
    }
    a = step(a, correct === coin(2))
    random += a.score
    b = step(b, !!correct)
    constant += b.score
    c = step(c, null)
    skip += c.score
    d = step(d, true)
    accurate += d.score
  }
  console.log({ random, constant, skip, accurate })
  expect(Math.max(random, constant)).toBeLessThan(0)
  expect(skip).toBe(0)
  expect(accurate).toBeGreaterThan(0)
})
it('separates rules, scoring, generation, presets, incomplete runs and persists unrelated PBs', () => {
  const s: Session = { ...play(rush), reason: 'time' }
  const key = competitionKey(s)
  for (const reason of ['shortage', 'stop', 'cancel'] as const)
    expect(competitionKey({ ...s, reason })).toBeNull()
  for (const patch of [
    { mode: 'Practice' },
    { mode: 'Survival' },
    { division: 'Analysis' },
    { game: 'multi' },
    { format: 'all' },
    { balance: { ...s.settings.balance, initial: 2 } },
    { rush: { ...s.settings.rush!, fixed: true } },
    { balance: { ...s.settings.balance, lives: 1 } },
    { balance: { ...s.settings.balance, seconds: 300 } },
  ] as const)
    expect(competitionKey({ ...s, settings: { ...s.settings, ...patch } })).not.toBe(key)
  for (const k of ['generator', 'scoring', 'difficulty', 'rules'])
    expect(competitionKey({ ...s, versions: { ...s.versions, [k]: 44 } })).not.toBe(key)
  expect(summary(s)).toMatchObject({ peak: 1, accuracy: 100, wrong: 0, median: 50 })
  let store = ''
  vi.stubGlobal('localStorage', {
    getItem: () => store || null,
    setItem: (_: string, v: string) => (store = v),
  })
  try {
    keepBest(s)
    const next = { ...s, id: '2', score: 160 }
    keepBest(next)
    keepBest(s)
    expect(comparison(next, [next, s])?.best).toEqual({ score: 160, id: '2', previous: 100 })
  } finally {
    vi.unstubAllGlobals()
  }
})
