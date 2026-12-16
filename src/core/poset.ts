export type Relation = readonly [lower: string, upper: string]
export interface Definition {
  readonly nodes: readonly string[]
  readonly relations: readonly Relation[]
  readonly poison?: readonly string[]
}

export const MAX_NODES = 256
const MAX_RELATIONS = MAX_NODES ** 2

export function* bits(mask: bigint) {
  if (mask < 0n) throw new RangeError('Negative mask')
  while (mask) {
    const bit = mask & -mask
    yield bit
    mask ^= bit
  }
}

function checkList(value: unknown, limit: number) {
  if (!Array.isArray(value) || value.length > limit) throw new RangeError('Invalid list or size')
}

/** Bit indices follow declaration order. All public order masks include the element itself. */
export class Poset {
  readonly nodes: readonly string[]
  readonly all: bigint
  readonly poison: bigint
  readonly fixed: bigint
  readonly covers: readonly Relation[]
  readonly #indices = new Map<string, bigint>()
  readonly #ids = new Map<bigint, string>()
  readonly #up = new Map<bigint, bigint>()
  readonly #down = new Map<bigint, bigint>()

  constructor({ nodes, relations, poison = [] }: Definition) {
    checkList(nodes, MAX_NODES)
    checkList(relations, MAX_RELATIONS)
    this.nodes = Object.freeze([...nodes])
    this.all = (1n << BigInt(nodes.length)) - 1n
    for (const [i, id] of nodes.entries()) {
      if (typeof id !== 'string' || !id.trim() || id.length > 1024 || this.#indices.has(id)) {
        throw new TypeError('Invalid or duplicate node ID')
      }
      const bit = 1n << BigInt(i)
      this.#indices.set(id, bit)
      this.#ids.set(bit, id)
      this.#up.set(bit, bit)
      this.#down.set(bit, bit)
    }
    this.poison = this.mask(poison)
    for (const edge of relations) {
      if (!Array.isArray(edge) || edge.length !== 2) throw new TypeError('Invalid relation')
      const x = this.bit(edge[0])
      const y = this.bit(edge[1])
      if (x === y) throw new RangeError('Strict self-relation')
      this.#up.set(x, this.up(x) | y)
    }

    // Warshall with one BigInt row per vertex. Input need not be topologically sorted.
    for (const [k, above] of this.#up) {
      for (const [x, row] of this.#up) {
        if (row & k) this.#up.set(x, row | above)
      }
    }
    let fixed = 0n
    for (const [x, row] of this.#up) {
      if (row & this.poison) fixed |= x
      for (const y of bits(row ^ x)) {
        if (this.up(y) & x) throw new RangeError('Cycle')
        this.#down.set(y, this.down(y) | x)
      }
    }
    this.fixed = fixed

    const covers: Relation[] = []
    for (const [x, row] of this.#up) {
      for (const y of bits(row ^ x)) {
        // x < y is a cover iff the closed interval contains only its endpoints.
        if ((row & this.down(y)) === (x | y)) {
          covers.push(Object.freeze([this.id(x), this.id(y)] as const))
        }
      }
    }
    this.covers = Object.freeze(covers)
    Object.freeze(this)
  }

  bit(id: string): bigint {
    const bit = this.#indices.get(id)
    if (bit === undefined) throw new RangeError('Unknown node')
    return bit
  }

  id(bit: bigint): string {
    const id = this.#ids.get(bit)
    if (id === undefined) throw new RangeError('Invalid node bit')
    return id
  }

  up(bit: bigint): bigint {
    const row = this.#up.get(bit)
    if (row === undefined) throw new RangeError('Invalid node bit')
    return row
  }

  down(bit: bigint): bigint {
    const row = this.#down.get(bit)
    if (row === undefined) throw new RangeError('Invalid node bit')
    return row
  }

  mask(ids: readonly string[]): bigint {
    checkList(ids, this.nodes.length)
    let mask = 0n
    for (const id of ids) {
      const bit = this.bit(id)
      if (mask & bit) throw new RangeError('Duplicate ID')
      mask |= bit
    }
    return mask
  }

  ids(mask: bigint): string[] {
    return Array.from(bits(mask), (bit) => this.id(bit))
  }

  /** M5: a live board is an order ideal containing every poison. */
  validate(remaining: bigint) {
    if (
      typeof remaining !== 'bigint' ||
      remaining & ~this.all ||
      (remaining & this.fixed) !== this.fixed
    ) {
      throw new RangeError('Invalid position or missing poison')
    }
    for (const x of bits(remaining)) {
      if (this.down(x) & ~remaining) throw new RangeError('Not an order ideal')
    }
  }
}

export function taggedId(heap: number, id: string): string {
  return heap + ':' + id
}

export function directSum(heaps: readonly Poset[]): Poset {
  checkList(heaps, MAX_NODES)
  if (heaps.reduce((n, heap) => n + heap.nodes.length, 0) > MAX_NODES) {
    throw new RangeError('Sum too large')
  }
  const nodes: string[] = []
  const relations: Relation[] = []
  const poison: string[] = []
  for (const [i, heap] of heaps.entries()) {
    const tag = (id: string) => taggedId(i, id)
    nodes.push(...heap.nodes.map(tag))
    poison.push(...heap.ids(heap.poison).map(tag))
    for (const [x, y] of heap.covers) relations.push([tag(x), tag(y)])
  }
  return new Poset({ nodes, relations, poison })
}
