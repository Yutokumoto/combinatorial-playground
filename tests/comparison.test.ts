import { expect, it } from 'vitest'
import { Poset, type Definition } from '../src/core/poset'
import { move } from '../src/core/game'
import { reference } from '../src/analysis/reference'
import { grundy, outcome } from '../src/analysis/solver'
import { chain, exact, orderedPairs } from './helpers'

function* subsets<T>(items: readonly T[]) {
  for (let i = 0; i < 2 ** items.length; i++) {
    yield items.filter((_, j) => i & (1 << j))
  }
}

function compare(def: Definition, game: Poset, ids: readonly string[]) {
  const remaining = game.mask(ids)
  const expected = reference(def, ids)
  const result = exact(game, remaining)
  expect({ sg: result.sg, pn: result.pn, wins: result.wins }).toEqual(expected)
  expect(grundy(game, remaining)).toBe(expected.sg)
  expect(outcome(game, remaining)).toBe(expected.pn)
  expect(result.options.map((o) => o.id)).toEqual(ids)
  return result.options
}

it('checks every ordered DAG, poison subset and reachable ideal through four nodes', () => {
  let graphs = 0
  let definitions = 0
  let positions = 0
  let moves = 0
  for (let n = 0; n <= 4; n++) {
    const nodes = chain(n).nodes
    for (const relations of subsets(orderedPairs(nodes))) {
      graphs++
      for (const poison of subsets(nodes)) {
        definitions++
        const def = { nodes, relations, poison }
        const game = new Poset(def)
        // Enumerate independently, checking just the raw implications y present => x present.
        for (const ids of subsets(nodes)) {
          if (poison.some((p) => !ids.includes(p))) continue
          if (relations.some(([x, y]) => ids.includes(y) && !ids.includes(x))) continue
          positions++
          const remaining = game.mask(ids)
          for (const option of compare(def, game, ids)) {
            moves++
            const step = move(game, remaining, option.id)
            const removed = new Set([option.id])
            // Relations here are in topological order, so one forward pass suffices.
            for (const [x, y] of relations) {
              if (removed.has(x) && ids.includes(y)) removed.add(y)
            }
            expect(step.removed).toBe(game.mask([...removed]))
            if (poison.some((id) => removed.has(id))) {
              expect(step.kind).toBe('poison')
              expect(option).toEqual({ id: option.id, kind: 'poison' })
            } else {
              if (step.kind === 'poison') throw new Error('Unexpected poison')
              const next = ids.filter((id) => !removed.has(id))
              expect(game.ids(step.remaining)).toEqual(next)
              game.validate(step.remaining)
              const { sg, pn } = reference(def, next)
              expect(option).toEqual({ id: option.id, kind: 'safe', sg, pn })
            }
          }
        }
      }
    }
  }
  expect(graphs).toBe(76)
  expect(definitions).toBe(1099)
  expect(positions).toBe(3024)
  expect(moves).toBe(8692)
})

it('compares 512 seeded DAGs with shuffled labels, redundant edges and variable poison', () => {
  let seed = 0xdec2026
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  for (let trial = 0; trial < 512; trial++) {
    const nodes = [...chain(5 + (trial % 6)).nodes]
    const density = random()
    const relations = orderedPairs(nodes)
      .filter(() => random() < density)
      .reverse()
    for (let i = nodes.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[nodes[i], nodes[j]] = [nodes[j]!, nodes[i]!]
    }
    const poison = nodes.filter(() => random() < (trial % 4) / 8)
    const def = { nodes, relations, poison }
    compare(def, new Poset(def), nodes)
  }
})
