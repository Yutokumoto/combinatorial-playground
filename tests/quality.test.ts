import { expect, it } from 'vitest'
import { Poset } from '../src/core/poset'
import { reference } from '../src/analysis/reference'
import { chomp } from '../src/puzzle/boards'
import { classify, keys, difficulty } from '../src/puzzle/classification'
import { generate, verify } from '../src/puzzle/generator'
import { inspect } from '../src/puzzle/review'
import { defaults, type RequestSpec, type Board, type Shape } from '../src/puzzle/types'

const req: RequestSpec = {
  seed: 453,
  level: 3,
  game: 'chomp',
  format: 'best',
  mode: 'Rush',
  weights: defaults.weights.Mental,
  recent: [],
}
const shape = (board: Board): Shape => ({ parameter: '', rule: '', variants: [{ value: '', board }] })
it('separates exact and canonical keys, including complete tagged heap permutations', () => {
  const a = keys('chomp', shape(chomp([4, 2])))
  const b = keys('chomp', shape(chomp([2, 2, 1, 1])))
  expect(a.exact).not.toBe(b.exact)
  expect(a.canonical).toBe(b.canonical)
  const left = shape({
    nodes: ['0:a', '0:b', '1:a'],
    relations: [['0:a', '0:b']],
    piles: [['0:a', '0:b'], ['1:a']],
  })
  const right = shape({
    nodes: ['0:a', '1:a', '1:b'],
    relations: [['1:a', '1:b']],
    piles: [['0:a'], ['1:a', '1:b']],
  })
  for (const game of ['multi', 'nim'] as const)
    expect(keys(game, left).canonical).toBe(keys(game, right).canonical)
  expect(keys('multi', left).canonical).not.toBe(
    keys('multi', shape({ ...right.variants[0]!.board, relations: [] })).canonical,
  )
})

it('never reuses a Rush shape even beyond 12 rounds and only offers certified moves', () => {
  const history: NonNullable<RequestSpec['history']> = []
  const seen = new Set()
  for (let n = 0; n < 40; n++) {
    const { question: q, solution } = generate({ ...req, history, seed: n * 17313 })
    const id = keys(q.game, q).canonical
    expect(seen.has(id)).toBe(false)
    seen.add(id)
    expect(verify(q, q.format)?.answers).toEqual(solution.answers)
    history.push({ question: q, profile: solution.profile! })
  }
  const only = generate({ ...req, seed: 0 }, 1)
  expect(() => generate({ ...req, seed: 0, history: [{ question: only.question }] }, 1)).toThrow()
}, 20000)

it('classifies all winning targets, and large hook patterns are not rated high', () => {
  const board = chomp([4, 3, 2])
  const ref = reference(board)
  const p = new Poset(board)
  const info = classify('chomp', board, ref.wins)
  if (info.kind !== 'chomp') throw Error()
  expect(info.steps).toBe(2)
  expect(info.routes.map((r) => r.id)).toEqual(ref.wins)
  for (const route of info.routes) {
    expect(reference(board, p.ids(p.all & ~p.up(p.bit(route.id)))).pn).toBe('P')
  }
  const hook = classify('chomp', chomp([7, 1, 1, 1, 1]), ['1,6'])
  expect(difficulty(hook, 'best', [5, 5, 5, 5, 5, 5], req.weights).estimate).toBeLessThanOrEqual(2)
})
it('distinguishes rooted lattices from trees and checks every root against all vertices', () => {
  const diamond = {
    nodes: ['r', 'a', 'b', 'z'],
    relations: [
      ['r', 'a'],
      ['r', 'b'],
      ['a', 'z'],
      ['b', 'z'],
    ],
  } as const
  expect(classify('general', diamond, [])).toMatchObject({
    tree: false,
    lattice: true,
    root: 'r',
    height: 3,
    width: 2,
  })
  for (const rootPoison of [true, false]) {
    const spec = { ...req, game: 'general', structure: 'Rooted', rootPoison } as const
    for (let i = 0; i < 8; i++) {
      const { question, solution } = generate({ ...spec, seed: i * 871 })
      const b = question.variants[0]!.board
      const p = new Poset(b)
      expect(p.up(p.bit('R'))).toBe(p.all)
      expect(!!p.poison).toBe(rootPoison)
      expect(solution.answers).toEqual(reference(b).wins)
      expect(solution.answers.includes('R')).toBe(!rootPoison)
    }
    if (!rootPoison) expect(() => generate({ ...spec, format: 'judge' })).toThrow(/Rooted/)
  }
})
it('excludes completion from all mixed modes and restores an exact board without cached answers', () => {
  for (const mode of ['Practice', 'Rush', 'Survival'] as const) {
    for (let n = 0; n < 15; n++) {
      const { question, solution } = generate({
        ...req,
        mode,
        game: 'mixed',
        format: 'mixed',
        level: 1,
        seed: n * 7381,
      })
      expect(question.format).not.toBe('completion')
      const b = question.variants[0]!.board
      const review = inspect({
        question: JSON.parse(JSON.stringify(question)),
        index: 0,
        remaining: new Poset(b).all,
      })
      expect(review?.answers).toEqual(solution.answers)
      expect(review?.current.wins).toEqual(reference(b).wins)
    }
  }
})

import { chompPool } from '../src/puzzle/pool'
it('rechecks all bundled boards and every stored winning destination', () => {
  for (const [r, wins] of chompPool) {
    const board = chomp(r)
    const valid = verify(shape(board), 'judge')
    expect(valid?.wins).toEqual(wins)
    const p = new Poset(board)
    const profile = classify('chomp', board, wins)
    if (profile.kind !== 'chomp') throw Error()
    for (const { id } of profile.routes) {
      const next = p.ids(p.all & ~p.up(p.bit(id)))
      const sub = {
        nodes: next,
        relations: board.relations.filter(([x, y]) => next.includes(x) && next.includes(y)),
        poison: ['1,1'],
      }
      expect(verify(shape(sub), 'judge')?.answers).toEqual(['P'])
    }
  }
})
