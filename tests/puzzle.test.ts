import { describe, expect, it } from 'vitest'
import { Poset } from '../src/core/poset'
import { reference } from '../src/analysis/reference'
import { generate, verify } from '../src/puzzle/generator'
import { defaults, games, initial, type RequestSpec } from '../src/puzzle/types'
import { clock, start, record, trial } from '../src/puzzle/session'
import { statistics, csv } from '../src/puzzle/log'

const req: RequestSpec = {
  game: 'nim',
  format: 'judge',
  seed: 413,
  level: 1,
  mode: 'Practice',
  weights: defaults.weights.Mental,
  recent: [],
}

describe('certified questions', () => {
  for (const game of games)
    for (const format of ['judge', 'best', 'completion'] as const)
      it(game + ' ' + format, () => {
        const spec = { ...req, game, format }
        const { question: q, solution } = generate(spec)
        const answers: string[] = []
        for (const v of q.variants) {
          const result = reference(v.board)
          if (format === 'judge') answers.push(result.pn)
          if (format === 'best') {
            expect(result.pn).toBe('N')
            answers.push(...result.wins)
          }
          if (format === 'completion' && result.pn === 'P') answers.push(v.value)
          if (game === 'nim') expect(v.board.piles!.reduce((g, p) => g ^ p.length, 0)).toBe(result.sg)
          if (game === 'divisor')
            for (const id of v.board.nodes)
              for (let i = 1; i <= Number(id); i++)
                if (Number(id) % i === 0) expect(v.board.nodes).toContain(String(i))
          if (game === 'chomp')
            for (const id of v.board.nodes) {
              const [y, x] = id.split(',').map(Number)
              if (y! > 1) expect(v.board.nodes).toContain([y! - 1, x].join(','))
              if (x! > 1) expect(v.board.nodes).toContain([y, x! - 1].join(','))
            }
        }
        expect(answers.length).toBeGreaterThan(0)
        expect(solution.answers).toEqual(answers)
        expect(generate(spec)).toEqual(generate(spec))
        for (const level of [2, 3, 4, 5]) {
          const item = generate({ ...spec, level, seed: level * 103 })
          expect(item.solution.answers.length).toBeGreaterThan(0)
          expect(item.question.level).toBe(level)
        }
      })
  it('requires all candidates, supports multiple answers and rejects exhausted budgets', () => {
    const p = { nodes: ['x'], relations: [], poison: ['x'] }
    const n = { nodes: ['x', 'y', 'z'], relations: [] }
    const shape = {
      parameter: 'size',
      rule: '',
      variants: [
        { value: '1', board: p },
        { value: '2', board: n },
        { value: '3', board: p },
      ],
    }
    expect(verify(shape, 'completion')!.answers).toEqual(['1', '3'])
    expect(verify(shape, 'completion', 0)).toBeUndefined()
    expect(
      verify({ ...shape, variants: shape.variants.map((v) => ({ ...v, board: n })) }, 'completion'),
    ).toBeUndefined()
    expect(verify({ ...shape, variants: shape.variants.slice(0, 1) }, 'best')).toBeUndefined()
    expect(() => generate(req, 0)).toThrow()
    expect(() => generate({ ...req, weights: [0, 0, 0, 0, 0, 0] })).toThrow()
  })
  it('avoids recent puzzles and samples both P and N', () => {
    const counts = new Set<string>()
    const first = generate(req).question
    expect(generate({ ...req, recent: [first.id] }).question.id).not.toBe(first.id)
    for (let i = 0; i < 30; i++) counts.add(generate({ ...req, seed: i * 1337 }).solution.answers[0]!)
    expect([...counts].sort()).toEqual(['N', 'P'])
  })
})

describe('competition rules', () => {
  const { question, solution } = generate(req)
  const first = start({ ...initial, mode: 'Rush' }, 'test')
  const attempt = {
    question,
    answer: solution.answers[0]!,
    shown: 9000,
    now: 11000,
    stop: false,
    wait: 9000,
    trials: 0,
    hints: 0,
    changes: 0,
  }
  it('uses submission time with exclusive deadline and excludes generation wait', () => {
    expect(clock(first, 9000, 11000)).toBe(118000)
    const next = record(first, attempt, solution)
    expect(next.remaining).toBe(118000)
    expect(next.score).toBe(100)
    const expired = record(next, { ...attempt, now: 127000 }, solution)
    expect(expired.reason).toBe('time')
    expect(expired.entries[1]!.answer).toBeNull()
    expect(record(expired, attempt, solution)).toBe(expired)
    expect(record(next, { ...attempt, now: 126999 }, solution).score).toBe(210)
  })
  it('caps combos, allows negative scores and charges skips once', () => {
    expect(record({ ...first, combo: 20, level: 2 }, attempt, solution).score).toBe(400)
    const miss = record(first, { ...attempt, answer: 'wrong' }, solution)
    expect(miss).toMatchObject({ score: -150, combo: 0, lives: 2 })
    const skip = record(miss, { ...attempt, answer: null }, solution)
    expect(skip).toMatchObject({ score: -150, lives: 1 })
    expect(record(skip, { ...attempt, answer: null }, solution).reason).toBe('lives')
  })
  it('applies tuner values, progression and practice rules', () => {
    const setup = { ...initial, balance: { ...defaults, interval: 2, base: 140 } }
    const s = start({ ...setup, mode: 'Survival' }, 'test')
    setup.balance.base = 999
    const next = record(s, attempt, solution)
    expect(next.score).toBe(140)
    expect(record(next, attempt, solution).level).toBe(2)
    const practice = start(initial, 'test')
    expect(record(practice, { ...attempt, answer: null, now: 1e7 }, solution)).toMatchObject({
      lives: 3,
      score: 0,
    })
    expect(() => record(s, attempt)).toThrow()
  })
  it('does not change original positions on virtual moves and rejects Mental simulation', () => {
    const poset = new Poset({ nodes: ['a', 'b'], relations: [] })
    const past: bigint[] = []
    expect(trial('Analysis', poset, past, 'a')).toEqual([2n])
    expect(past).toEqual([])
    expect(poset.all).toBe(3n)
    expect(() => trial('Mental', poset, past, 'a')).toThrow()
  })
  it('aggregates answered items, logs skips separately and escapes spreadsheet formulas', () => {
    const s = record(
      record(first, attempt, solution),
      { ...attempt, answer: 'wrong', now: 13000 },
      solution,
    )
    const end = record(s, { ...attempt, answer: null }, solution)
    expect(statistics(end.entries)).toEqual({
      accuracy: 50,
      median: 3000,
      mean: 3000,
      n: 2,
      correct: 1,
      skips: 1,
    })
    expect(csv([{ ...end, settings: { ...initial, player: '=1+2' } }])).toContain("'=1+2")
  })
})
