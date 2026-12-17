import { Poset, directSum, taggedId, type Relation } from '../core/poset'
import type { Board, Game, Shape, Preferences } from './types'

export type Random = (size: number) => number
export function seeded(seed: number): Random {
  return (size) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * size)
  }
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
function chain(length: number): Board {
  const nodes = range(length).map(String)
  return { nodes, relations: nodes.slice(1).map((id, i) => [nodes[i]!, id]) }
}

// One connected DAG. Orient by numeric index, attach every new vertex to the existing graph.
function general(n: number, r: Random): Board {
  const order = range(n)
  const nodes = order.map((i) => String.fromCharCode(64 + i))
  const edges: Relation[] = []
  const seen: number[] = []
  while (order.length) {
    const [x] = order.splice(r(order.length), 1)
    const contact = r(seen.length)
    seen.forEach((y, i) => {
      if (i === contact || r(8) === 0)
        edges.push([nodes[Math.min(x!, y) - 1]!, nodes[Math.max(x!, y) - 1]!])
    })
    seen.push(x!)
  }
  return { nodes, relations: edges }
}

// Construct the order above R. Multiple minima need not be independent.
export function branches(n: number, r: Random, kind = r(5)): Board {
  if (kind === 4) return general(n, r)
  const count = Math.max(kind === 3 ? 6 : kind === 1 ? 5 : 4, n)
  const nodes = range(count).map((i) => String.fromCharCode(64 + i))
  const relations: Relation[] = []
  const edge = (i: number, j: number) => relations.push([nodes[i]!, nodes[j]!])
  if (kind === 0) {
    // Independent unequal chains, optionally with additional isolated vertices.
    const split = 1 + r(Math.floor((count - 1) / 2))
    for (let i = 1; i < count; i++) if (i !== split && (i !== count - 1 || r(2))) edge(i - 1, i)
  } else if (kind === 1) {
    edge(0, 2)
    edge(1, 2)
    edge(3, 4)
    for (let i = 5; i < count; i++) edge(r(i), i)
  } else if (kind === 2) {
    const width = 2 + r(Math.min(3, count - 3))
    for (let i = 0; i < width; i++) edge(i, width)
    for (let i = width + 1; i < count; i++) edge(width + r(i - width), i)
  } else {
    edge(0, 1)
    edge(0, 2)
    edge(1, 3)
    edge(2, 3)
    for (let i = 5; i < count; i++) if (r(3)) edge(4 + r(i - 4), i)
  }
  return { nodes, relations }
}

export function sum(heaps: Board[]): Board {
  const game = directSum(heaps.map((h) => new Poset(h)))
  return {
    nodes: game.nodes,
    relations: game.covers,
    piles: heaps.map((h, i) => h.nodes.map((id) => taggedId(i, id))),
  }
}

export function chomp(rows: number[]): Board {
  const nodes: string[] = [],
    relations: Relation[] = []
  rows.forEach((length, y) => {
    for (const x of range(length)) {
      const id = [y + 1, x].join(',')
      nodes.push(id)
      if (x > 1) relations.push([[y + 1, x - 1].join(','), id])
      if (y) relations.push([[y, x].join(','), id])
    }
  })
  return { nodes, relations, poison: ['1,1'] }
}

export function divisors(n: number) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 360) throw new RangeError('Invalid dividend')
  return range(n)
    .filter((i) => n % i === 0)
    .map(String)
}
// Safe moves delete multiples and always preserve 1 and the order ideal.
export function middle(ids: string[], r: Random) {
  let left = ids
  const moves = 1 + r(Math.ceil(ids.length / 3))
  for (let i = 0; i < moves && left.length > 2; i++) {
    const x = Number(left[1 + r(left.length - 1)])
    const next = left.filter((y) => Number(y) % x !== 0)
    left = next.length > 1 ? next : left.slice(0, -1)
  }
  return left
}
export function divisor(nodes: string[]): Board {
  const relations: Relation[] = []
  for (const x of nodes)
    for (const y of nodes) if (x !== y && Number(y) % Number(x) === 0) relations.push([x, y])
  return { nodes, relations, poison: ['1'] }
}

export function build(
  game: Game,
  d: number,
  fill: boolean,
  r: Random,
  options: Preferences = {},
  expand = false,
): Shape {
  function make(
    rule: string,
    parameter: string,
    values: number[],
    construct: (n: number) => Board,
  ): Shape {
    return {
      rule,
      parameter: fill ? parameter : '',
      variants: values.map((n) => ({ value: String(n), board: construct(n) })),
    }
  }
  switch (game) {
    case 'chomp': {
      const wide = !fill && (d >= 3 || expand)
      const width = wide ? 3 + r(2 + Math.min(d, 3)) : 2 + r(2) + Math.floor(d / 2)
      const rows = [width]
      const count = wide ? 3 + r(2 + Math.min(d - 1, 2)) : 2 + r(1 + Math.ceil(d / 2))
      while (rows.length < count) rows.push(1 + r(wide ? width : rows.at(-1)!))
      rows.sort((a, b) => b - a)
      const i = r(rows.length)
      const lo = rows[i + 1] ?? 1,
        hi = rows[i - 1] ?? Math.min(6, width + 2)
      return make(
        '選んだマスと、その右・下・右下を食べます。左上の毒を食べると負け。',
        '上から' + (i + 1) + '行目の長さ',
        fill ? range(hi - lo + 1).map((k) => lo + k - 1) : [rows[i]!],
        (n) => chomp(rows.map((v, j) => (i === j ? n : v))),
      )
    }
    case 'divisor': {
      const pool = [
        12, 18, 20, 24, 28, 30, 36, 40, 42, 48, 54, 60, 66, 70, 72, 84, 90, 96, 108, 120, 144, 180, 210,
        240, 360,
      ]
      const n = expand ? pool[r(pool.length)]! : pool[Math.min(pool.length - 1, (d - 1) * 3 + r(10))]!
      const ids = divisors(n)
      if (!fill) {
        const stage = options.divisorStage ?? 'mixed'
        const full = stage === 'initial' || (stage === 'mixed' && r(2) === 0)
        const left = full ? ids : middle(ids, r)
        return make('選んだ数とその倍数を取ります。毒の1を取ると負け。', '', [left.length], () => ({
          ...divisor(left),
          dividend: n,
        }))
      }
      const cap = Math.min(ids.length, 5 + 2 * d)
      const counts = range(cap - 2).map((k) => k + 2)
      return make(
        n + ' の約数から、選んだ数とその倍数を取ります。毒の 1 を取ると負け。',
        '残す約数の個数（小さい順）',
        counts,
        (k) => ({ ...divisor(ids.slice(0, k)), dividend: n }),
      )
    }
    case 'general': {
      const rooted = options.structure === 'Rooted' || (options.structure === 'Mixed' && r(2) === 1)
      const size = 2 + d + r(expand ? 5 : 3)
      const base = rooted ? branches(size, r) : general(size, r)
      const peak = base.nodes.at(-1)!
      return make(
        '選んだ駒と、線を上にたどれる駒をすべて取ります。',
        peak + ' の下に足す縦一列の駒数',
        fill ? [0, ...range(d + 2)] : [0],
        (n) => {
          const extra = chain(n)
          return {
            nodes: [...base.nodes, ...extra.nodes, ...(rooted ? ['R'] : [])],
            poison: rooted && options.rootPoison ? ['R'] : [],
            relations: [
              ...base.relations,
              ...extra.relations,
              ...(rooted ? [...base.nodes, ...extra.nodes].map((id) => ['R', id] as const) : []),
              ...(n ? [[String(n), peak] as const] : []),
            ],
          }
        },
      )
    }
    case 'nim':
    case 'multi': {
      const nim = game === 'nim'
      const count = nim ? 1 + r(expand ? 4 : 2 + Math.floor(d / 2)) : 1 + r(1 + Math.floor(d / 3))
      const heaps = range(count).map(() =>
        nim ? chain(1 + r(d + (expand ? 4 : 2))) : general(2 + r(2 + Math.floor(d / 2)), r),
      )
      const max = d + 2
      return make(
        nim
          ? '1つの山から石を1個以上取ります。選んだ石から上が消えます。'
          : '1つの山で、選んだ駒と線を上にたどれる駒をすべて取ります。',
        nim ? '一番右の山の石の数' : '右に足す縦一列の駒数',
        fill ? [0, ...range(max)] : [1 + r(max)],
        (n) => sum([...heaps, chain(n)]),
      )
    }
  }
}
