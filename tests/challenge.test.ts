import { it, expect, vi } from 'vitest'
import { catalog } from '../src/puzzle/catalog'
import { certify } from '../src/puzzle/certify'
import { verify } from '../src/puzzle/generator'
import { reference } from '../src/analysis/reference'
import { Poset } from '../src/core/poset'
import { move } from '../src/core/game'
import { rows } from '../src/puzzle/classification'
import {
  PlayTime,
  attempted,
  fresh,
  loadProgress,
  saveProgress,
  progressKey,
} from '../src/puzzle/progress'
import { createTree, write, extend } from '../src/puzzle/manual'

it('every fixed key agrees with exact analysis and all related positions are legal descendants', () => {
  expect(new Set(catalog.map((q) => q.id)).size).toBe(catalog.length)
  expect(catalog.length).toBe(22)
  for (const q of catalog) {
    const board = q.variants[0]!.board
    const grade = certify(q)
    const { answers, wins } = verify(q, q.format)!
    const answer =
      q.format === 'all'
        ? JSON.stringify([...answers].reverse())
        : q.format === 'piles'
          ? answers.join(',')
          : answers[0]!
    expect(grade(answer)).toBe(true)
    expect(grade('')).toBe(false)
    if (board.nodes.length <= 12) {
      const ref = reference(board)
      expect(ref.wins).toEqual(wins)
      if (q.format === 'piles')
        expect(board.piles!.map((ids) => String(reference(board, ids).sg))).toEqual(answers)
    }
    if (q.rectangle) {
      expect(wins.length).toBeGreaterThan(0)
      expect(['best', 'all']).toContain(q.format)
      const [h, w] = q.rectangle.split('×').map(Number)
      expect(h).toBeLessThanOrEqual(w!)
      expect(rows(board.nodes)).toEqual(Array(h).fill(w))
    }
    if (q.related) {
      const rect = catalog.find((x) => x.rectangle === q.related)!
      const p = new Poset(rect.variants[0]!.board)
      const goal = p.mask(board.nodes)
      p.validate(goal)
      let mask = p.all
      for (const id of p.nodes)
        if (mask & p.bit(id) && !(goal & p.bit(id))) {
          const step = move(p, mask, id)
          if (step.kind === 'poison') throw Error()
          mask = step.remaining
        }
      expect(mask).toBe(goal)
    }
  }
  expect(() => certify(catalog[0]!, 0)).toThrow()
  expect(() => certify({ ...catalog[0]!, version: 2 })).toThrow()
})
it('pauses active time, keeps reveal distinct on retry and separates saved problems, versions and divisions', () => {
  const time = new PlayTime(90)
  time.resume(20)
  time.pause(50)
  time.pause(70)
  time.resume(1000)
  expect(time.read(1010)).toBe(130)
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  })
  try {
    const q = catalog[0]!,
      other = catalog[1]!
    const p = new Poset(q.variants[0]!.board)
    const a = {
      ...fresh(q, 'Analysis'),
      workspace: write(extend(createTree(p), p, '2,1')!, { text: '記録' }),
      virtual: true,
    }
    saveProgress(q, a)
    saveProgress(other, fresh(other, 'Analysis'))
    expect(loadProgress(q, 'Analysis')).toEqual(a)
    expect(loadProgress(q, 'Mental')).toBeNull()
    expect(loadProgress({ ...q, version: 2 }, 'Analysis')).toBeNull()
    expect(attempted(a, '1,2', false).status).toBe('挑戦中')
    const clear = attempted(a, '2,3', true)
    expect(clear.status).toBe('自力クリア')
    expect(attempted(attempted(a, null, false), '2,3', true).status).toBe('解答閲覧済み')
    data.set(progressKey(q, 'Mental'), JSON.stringify({ ...a, division: 'Mental' }))
    expect(() => loadProgress(q, 'Mental')).toThrow()
    data.set(progressKey(q, 'Analysis'), '{bad')
    expect(() => loadProgress(q, 'Analysis')).toThrow()
    expect(loadProgress(other, 'Analysis')).toEqual(fresh(other, 'Analysis'))
  } finally {
    vi.unstubAllGlobals()
  }
})
