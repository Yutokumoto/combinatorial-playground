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

function sum(heaps: Board[]): Board {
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

// Small exact integers only. Every prefix in numeric order is a divisor ideal.
function divisor(nodes: string[]): Board {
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
      const ids = range(n)
        .filter((k) => n % k === 0)
        .map(String)
      const cap = Math.min(ids.length, 5 + 2 * d)
      const counts = range(cap - 2).map((k) => k + 2)
      return make(
        n + ' の約数から、選んだ数とその倍数を取ります。毒の 1 を取ると負け。',
        '残す約数の個数（小さい順）',
        fill ? counts : [counts[r(counts.length)]!],
        (k) => ({ ...divisor(ids.slice(0, k)), dividend: n }),
      )
    }
    case 'general': {
      const base = general(2 + d + r(expand ? 5 : 3), r)
      const rooted = options.structure === 'Rooted' || (options.structure === 'Mixed' && r(2) === 1)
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
