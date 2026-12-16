import { Poset, type Definition, type Relation } from '../src/core/poset'
import { analyze } from '../src/analysis/solver'

export function chain(n: number): Definition {
  const nodes = Array.from({ length: n }, (_, i) => String(i))
  return { nodes, relations: nodes.slice(1).map((id, i) => [String(i), id]) }
}

export function exact(game: Poset, remaining = game.all) {
  const result = analyze(game, remaining)
  if (result.status !== 'complete') throw new Error('Expected exact analysis')
  return result
}

export function orderedPairs(nodes: readonly string[]): Relation[] {
  return nodes.flatMap((x, i) => nodes.slice(i + 1).map((y) => [x, y] as const))
}
