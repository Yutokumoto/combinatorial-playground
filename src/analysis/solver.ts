import { bits, type Poset } from '../core/poset'

export type PN = 'P' | 'N'
export type Option = { id: string; kind: 'poison' } | { id: string; kind: 'safe'; sg: number; pn: PN }

export type Analysis =
  | { status: 'complete'; sg: number; pn: PN; wins: string[]; options: Option[] }
  | { status: 'partial'; pn: 'N' | 'unknown'; wins: string[]; options: Option[] }
  | { status: 'unknown' }

const LIMIT = Symbol('state limit')
const MAX_STATES = 100_000
const classify = (sg: number): PN => (sg === 0 ? 'P' : 'N')

/** Each request owns its tables. A budget counts expanded nonempty subproblems. */
class Search {
  readonly #sg = new Map<bigint, number>([[0n, 0]])
  readonly #pn = new Map<bigint, PN>([[0n, 'P']])
  #left: number

  constructor(
    readonly game: Poset,
    limit = MAX_STATES,
  ) {
    if (!Number.isSafeInteger(limit) || limit < 0 || limit > MAX_STATES) {
      throw new RangeError('Invalid state limit')
    }
    this.#left = limit
  }

  #charge() {
    if (this.#left === 0) throw LIMIT
    this.#left--
  }

  // Connectivity of the comparability graph equals undirected Hasse connectivity.
  // Recompute on the surviving safe vertices, including after a splitting move.
  #components(mask: bigint): bigint[] {
    const parts: bigint[] = []
    while (mask) {
      let frontier = mask & -mask
      let part = 0n
      while (frontier) {
        const x = frontier & -frontier
        part |= x
        mask ^= x
        frontier = (frontier ^ x) | ((this.game.up(x) | this.game.down(x)) & mask)
      }
      parts.push(part)
    }
    return parts
  }

  #xor(parts: bigint[]): number {
    // Each nimber is <= number of moves <= MAX_NODES (256), so XOR is exact.
    let value = 0
    for (const part of parts) value ^= this.sg(part)
    return value
  }

  sg(mask: bigint): number {
    const cached = this.#sg.get(mask)
    if (cached !== undefined) return cached
    this.#charge()
    const parts = this.#components(mask)
    let value = 0
    if (parts.length > 1) {
      value = this.#xor(parts)
    } else {
      const children = new Set<number>()
      for (const x of bits(mask)) children.add(this.sg(mask & ~this.game.up(x)))
      while (children.has(value)) value++
    }
    this.#sg.set(mask, value)
    return value
  }

  pn(mask: bigint): PN {
    const cached = this.#pn.get(mask)
    if (cached) return cached
    this.#charge()
    let value: PN = 'P'
    const parts = this.#components(mask)
    if (parts.length > 1) {
      value = classify(this.#xor(parts))
    } else {
      for (const x of bits(mask)) {
        if (this.pn(mask & ~this.game.up(x)) === 'P') {
          value = 'N'
          break
        }
      }
    }
    this.#pn.set(mask, value)
    return value
  }
}

export function grundy(game: Poset, remaining = game.all, limit?: number): number | 'unknown' {
  game.validate(remaining)
  const search = new Search(game, limit)
  try {
    return search.sg(remaining & ~game.fixed)
  } catch (error) {
    if (error !== LIMIT) throw error
    return 'unknown'
  }
}

export function outcome(game: Poset, remaining = game.all, limit?: number): PN | 'unknown' {
  game.validate(remaining)
  const search = new Search(game, limit)
  try {
    return search.pn(remaining & ~game.fixed)
  } catch (error) {
    if (error !== LIMIT) throw error
    return 'unknown'
  }
}

/** Only 'complete' guarantees an exhaustive answer set for puzzle validation. */
export function analyze(game: Poset, remaining = game.all, limit?: number): Analysis {
  game.validate(remaining)
  const search = new Search(game, limit)
  const wins: string[] = []
  const options: Option[] = []
  // Safe moves preserve the entire poison down-set. Components can be played
  // independently, but a winning option must zero the XOR of the whole board.
  const safe = remaining & ~game.fixed
  const values = new Set<number>()
  try {
    for (const x of bits(remaining)) {
      const id = game.id(x)
      if (game.fixed & x) {
        options.push({ id, kind: 'poison' })
        continue
      }
      const sg = search.sg(safe & ~game.up(x))
      values.add(sg)
      if (sg === 0) wins.push(id)
      options.push({ id, kind: 'safe', sg, pn: classify(sg) })
    }
  } catch (error) {
    if (error !== LIMIT) throw error
    if (!options.length) return { status: 'unknown' }
    return { status: 'partial', pn: wins.length ? 'N' : 'unknown', wins, options }
  }
  let sg = 0
  while (values.has(sg)) sg++
  return { status: 'complete', sg, pn: classify(sg), wins, options }
}
