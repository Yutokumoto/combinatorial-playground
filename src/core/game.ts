import { Poset, MAX_NODES, type Relation } from './poset'

export type Transition =
  | { kind: 'poison'; removed: bigint; winner: 'opponent' }
  | { kind: 'empty'; removed: bigint; remaining: 0n; winner: 'mover' }
  | { kind: 'continue'; removed: bigint; remaining: bigint }

export function legalMoves(game: Poset, remaining = game.all): string[] {
  game.validate(remaining)
  return game.ids(remaining)
}

export function move(game: Poset, remaining: bigint, id: string): Transition {
  game.validate(remaining)
  const x = game.bit(id)
  if (!(remaining & x)) throw new RangeError('Node already removed')
  const removed = remaining & game.up(x)
  // Poison takes priority even if the board would otherwise be cleared.
  if (removed & game.poison) return { kind: 'poison', removed, winner: 'opponent' }
  const next = remaining ^ removed
  if (!next) return { kind: 'empty', removed, remaining: 0n, winner: 'mover' }
  return { kind: 'continue', removed, remaining: next }
}

/** Canonical for a fixed node order. No presentation, session or analysis data. */
export function stateKey(game: Poset, remaining = game.all): string {
  game.validate(remaining)
  const indices = new Map(game.nodes.map((id, i) => [id, i]))
  return JSON.stringify({
    schemaVersion: 1,
    gameType: 'poset',
    rules: 'upset-poison-v1',
    nodes: game.nodes,
    relations: game.covers.map(([x, y]) => [indices.get(x), indices.get(y)]),
    poison: game.ids(game.poison),
    remaining: game.ids(remaining),
  })
}

export function deserialize(key: string) {
  if (typeof key !== 'string' || key.length > 8_000_000) throw new RangeError('Invalid state size')
  const data = JSON.parse(key)
  if (
    data?.schemaVersion !== 1 ||
    data.gameType !== 'poset' ||
    data.rules !== 'upset-poison-v1' ||
    !Array.isArray(data.poison)
  )
    throw new TypeError('Invalid state schema')
  // Compact index pairs prevent dense orders from duplicating long IDs.
  if (
    !Array.isArray(data.nodes) ||
    data.nodes.length > MAX_NODES ||
    !Array.isArray(data.relations) ||
    data.relations.length > MAX_NODES ** 2
  ) {
    throw new RangeError('Invalid order size')
  }
  const relations = data.relations.map((pair: unknown): Relation => {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      !pair.every((i) => Number.isInteger(i) && i >= 0 && i < data.nodes.length)
    ) {
      throw new TypeError('Invalid edge indices')
    }
    return [data.nodes[pair[0]], data.nodes[pair[1]]]
  })
  const game = new Poset({ nodes: data.nodes, relations, poison: data.poison })
  const remaining = game.mask(data.remaining)
  game.validate(remaining)
  return { game, remaining }
}
