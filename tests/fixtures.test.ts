import { expect, it } from 'vitest'
import { directSum, Poset, type Definition } from '../src/core/poset'
import { move } from '../src/core/game'
import { reference } from '../src/analysis/reference'
import { analyze, grundy, outcome } from '../src/analysis/solver'
import { chain, exact, orderedPairs } from './helpers'

// Test fixtures only. No game-specific builders or rendering in the engine.
it('maps every move of D(12) to a 3 by 2 Chomp board', () => {
  const numbers = ['1', '2', '4', '3', '6', '12']
  const divisor = {
    nodes: numbers,
    relations: orderedPairs(numbers).filter(([a, b]) => Number(b) % Number(a) === 0),
    poison: ['1'],
  }
  const grid = {
    nodes: numbers,
    relations: [
      ['1', '2'],
      ['2', '4'],
      ['3', '6'],
      ['6', '12'],
      ['1', '3'],
      ['2', '6'],
      ['4', '12'],
    ],
    poison: ['1'],
  } as const
  const a = new Poset(divisor)
  const b = new Poset(grid)
  expect(exact(a)).toMatchObject(reference(grid))
  expect(exact(b)).toEqual(exact(a))
  for (const id of numbers) expect(move(a, a.all, id)).toEqual(move(b, b.all, id))
})

it('checks rectangular Chomp fixtures up to 4 by 4 and the lone poison', () => {
  for (let width = 1; width <= 4; width++) {
    for (let height = 1; height <= 4; height++) {
      const nodes = chain(width * height).nodes
      const relations = orderedPairs(nodes).filter(([a, b]) => Number(a) % width <= Number(b) % width)
      const def = { nodes, relations, poison: ['0'] }
      const result = exact(new Poset(def))
      expect(result.pn).toBe(nodes.length === 1 ? 'P' : 'N')
      if (nodes.length <= 12) expect(result).toMatchObject(reference(def))
    }
  }
})

it('checks three-dimensional exponent order against removal of multiples', () => {
  const nodes = ['1', '2', '3', '6', '5', '10', '15', '30']
  const relations = orderedPairs(nodes).filter(([x, y]) => {
    const i = nodes.indexOf(x)
    const j = nodes.indexOf(y)
    return (i & j) === i
  })
  const game = new Poset({ nodes, relations, poison: ['1'] })
  for (const x of nodes) {
    expect(game.ids(move(game, game.all, x).removed)).toEqual(
      nodes.filter((y) => Number(y) % Number(x) === 0),
    )
  }
})

it('compares a tagged sum with an independently specified raw graph', () => {
  const def: Definition = {
    nodes: ['0:0', '0:1', '0:2', '1:0', '1:1', '1:2', '2:0'],
    relations: [
      ['0:0', '0:1'],
      ['0:1', '0:2'],
      ['1:0', '1:1'],
      ['1:1', '1:2'],
    ],
    poison: ['1:1'],
  }
  const sum = directSum([
    new Poset(chain(3)),
    new Poset({ ...chain(3), poison: ['1'] }),
    new Poset(chain(1)),
  ])
  expect(exact(sum)).toMatchObject(reference(def))
  expect(sum.covers).toEqual(def.relations)
})

it('distinguishes a proven N from incomplete SG, and unknown from P', () => {
  const game = new Poset(chain(6))
  expect(outcome(game, game.all, 1)).toBe('N')
  expect(grundy(game, game.all, 1)).toBe('unknown')
  const pair = new Poset({ nodes: ['x', 'y'], relations: [] })
  expect(analyze(pair, pair.all, 1)).toMatchObject({ status: 'partial', wins: [], pn: 'unknown' })
  expect(grundy(pair)).toBe(0)
  expect(() => reference(chain(13))).toThrow()
})
