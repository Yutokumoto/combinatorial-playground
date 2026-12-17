import { Poset } from '../core/poset'
import { grundy } from '../analysis/solver'
import type { Board, Game, Format, Shape } from './types'

export function rows(ids: readonly string[]) {
  const shape: number[] = []
  for (const id of ids) {
    const [y, x] = id.split(',').map(Number)
    shape[y! - 1] = Math.max(shape[y! - 1] ?? 0, x!)
  }
  return shape
}
function transpose(r: number[]) {
  return Array.from({ length: r[0] ?? 0 }, (_, i) => r.filter((x) => x > i).length)
}
function ferrers(r: number[]) {
  return [r.join(','), transpose(r).join(',')].sort()[0]!
}

// A labeled order within a heap. Remove only the sum tag, never identify
// arbitrary posets by height, width or other structural fingerprints.
function orderKey(p: Poset, ids: readonly string[], tagged = false) {
  const local = (id: string) => (tagged ? id.slice(id.indexOf(':') + 1) : id)
  const set = new Set(ids)
  return JSON.stringify([
    ids.map(local).sort(),
    ids
      .filter((id) => p.bit(id) & p.poison)
      .map(local)
      .sort(),
    p.covers
      .filter(([x]) => set.has(x))
      .map(([x, y]) => [local(x), local(y)])
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  ])
}

export function keys(game: Game, shape: Shape) {
  const exact: string[] = [],
    canonical: string[] = []
  for (const { board: b } of shape.variants) {
    if (game === 'chomp') {
      const r = rows(b.nodes)
      exact.push(r.join(','))
      canonical.push(ferrers(r))
    } else if (game === 'nim' || game === 'multi') {
      const p = new Poset(b)
      const heaps = b.piles!.map((ids) => (game === 'nim' ? String(ids.length) : orderKey(p, ids, true)))
      exact.push(JSON.stringify(heaps))
      canonical.push(JSON.stringify(heaps.sort()))
    } else {
      const key = orderKey(new Poset(b), b.nodes)
      exact.push(key)
      canonical.push(key)
    }
  }
  return { exact: JSON.stringify([game, exact]), canonical: JSON.stringify([game, canonical]) }
}

// Components of the actual induced order, including all transitive comparisons.
export function components(p: Poset, mask: bigint) {
  const result: string[][] = []
  while (mask) {
    let part = mask & -mask
    for (;;) {
      let next = part
      for (const id of p.ids(part)) {
        const bit = p.bit(id)
        next |= (p.up(bit) | p.down(bit)) & mask
      }
      if (next === part) break
      part = next
    }
    result.push(p.ids(part))
    mask &= ~part
  }
  return result
}

export function rootFeatures(p: Poset, root: string) {
  const mask = p.all & ~p.bit(root)
  const parts = components(p, mask)
  const ids = p.ids(mask)
  const merges = ids.filter((y) => p.covers.filter(([, v]) => v === y).length > 1).length
  const chainLengths = parts.map((part) => structure(p, part).height)
  const maxRemoval = Math.max(0, ...ids.map((id) => p.ids(p.up(p.bit(id)) & mask).length))
  return {
    components: parts.length,
    chainLengths,
    mergeRate: merges / Math.max(1, ids.length),
    branches: p.covers.filter(([x]) => x === root).length,
    removalRatio: maxRemoval / Math.max(1, ids.length),
    family: parts.length > 1 ? (merges ? '部分合流' : '独立分岐') : merges ? '合流' : '単一分岐',
  }
}

function structure(p: Poset, ids: readonly string[]) {
  const mask = p.mask(ids)
  const above = ids.map((id) => p.ids(p.up(p.bit(id)) & mask & ~p.bit(id)))
  const index = new Map(ids.map((id, i) => [id, i]))
  // Dilworth: width = n - maximum matching on the strict comparability graph.
  const matches = new Map<string, number>()
  function augment(i: number, seen: Set<string>): boolean {
    for (const id of above[i]!) {
      if (seen.has(id)) continue
      seen.add(id)
      const old = matches.get(id)
      if (old === undefined || augment(old, seen)) {
        matches.set(id, i)
        return true
      }
    }
    return false
  }
  ids.forEach((_, i) => augment(i, new Set()))
  const heightMemo = new Map<number, number>()
  function height(i: number): number {
    if (!heightMemo.has(i))
      heightMemo.set(i, 1 + Math.max(0, ...above[i]!.map((id) => height(index.get(id)!))))
    return heightMemo.get(i)!
  }
  const n = ids.length,
    width = n - matches.size,
    h = Math.max(0, ...ids.map((_, i) => height(i)))
  const links = p.covers.filter(([x]) => index.has(x))
  const count = above.reduce((a, b) => a + b.length, 0)
  const branching = ids.filter(
    (id) => links.filter(([x]) => x === id).length > 1 || links.filter(([, x]) => x === id).length > 1,
  ).length
  const root = ids.find((id) => (p.up(p.bit(id)) & mask) === mask)
  const tree = !!root && links.length === n - 1
  // Test the lattice property on the induced heap, including non-tree examples.
  const lattice =
    n > 0 &&
    ids.every((x) =>
      ids.every((y) => {
        const a = p.bit(x),
          b = p.bit(y)
        const upper = p.up(a) & p.up(b) & mask,
          lower = p.down(a) & p.down(b) & mask
        return (
          ids.some((z) => upper & p.bit(z) && (upper & ~p.up(p.bit(z))) === 0n) &&
          ids.some((z) => lower & p.bit(z) && (lower & ~p.down(p.bit(z))) === 0n)
        )
      }),
    )
  return {
    height: h,
    width,
    density: n > 1 ? (2 * count) / (n * (n - 1)) : 0,
    chain: width === 1,
    antichain: count === 0,
    tree,
    lattice,
    branching,
    root,
  }
}

function factors(value: number) {
  const pairs: number[][] = []
  for (let p = 2; p <= value / p; p++) {
    let e = 0
    while (value % p === 0) {
      value /= p
      e++
    }
    if (e) pairs.push([p, e])
  }
  if (value > 1) pairs.push([value, 1])
  return pairs
}

function family(r: number[]) {
  if (r.length === 1 || r[0] === 1) return '一列'
  if (r[1] === 1) return '鉤形'
  if (r.length === 2 || r[0] === 2) return '二列形'
  if (new Set(r).size === 1) return '長方形'
  return '多段形'
}

export function classify(game: Game, b: Board, wins: readonly string[]) {
  const p = new Poset(b)
  if (game === 'chomp') {
    const r = rows(b.nodes)
    const routes = wins.map((id) => {
      const child = rows(p.ids(p.all & ~p.up(p.bit(id))))
      return { id, target: ferrers(child), family: family(child) }
    })
    const known = routes.find((t) => t.family === '鉤形' || t.family === '二列形')
    return {
      kind: game,
      rows: r.length,
      columns: r[0]!,
      steps: new Set(r).size - 1,
      symmetric: r.join() === transpose(r).join(),
      form: family(r),
      routes,
      targets: routes.map((t) => t.target),
      strategy: known?.family ?? family(r),
    }
  }
  const common = { targets: [] as string[] }
  if (game === 'nim') {
    const sizes = b.piles!.map((ids) => ids.length)
    const xor = sizes.reduce((x, y) => x ^ y, 0)
    return {
      ...common,
      kind: game,
      sizes,
      heaps: sizes.length,
      stones: b.nodes.length,
      xor,
      activeBits: xor.toString(2).split('1').length - 1,
      strategy: sizes.length <= 2 ? '二山' : 'XOR',
    }
  }
  if (game === 'multi') {
    const heaps = b.piles!.map((ids) => ({ ...structure(p, ids), sg: grundy(p, p.mask(ids)) }))
    return { ...common, kind: game, heaps, strategy: heaps.every((h) => h.chain) ? '鎖の和' : '独立山' }
  }
  if (game === 'divisor') {
    const n = b.dividend ?? Math.max(...b.nodes.map(Number))
    if (!Number.isSafeInteger(n) || n < 1 || n > 360) throw new Error('Invalid divisor board')
    return {
      ...common,
      kind: game,
      exponents: factors(n),
      ideal: b.nodes,
      components: components(p, p.all & ~p.fixed).length,
      winningFactors: wins.map((id) => factors(Number(id))),
      initial: b.nodes.includes(String(n)),
      strategy: factors(n).length > 2 ? '多軸' : '低次元',
    }
  }
  const info = structure(p, b.nodes)
  return {
    ...common,
    kind: game,
    ...info,
    rooted: info.root ? rootFeatures(p, info.root) : undefined,
    strategy: info.chain ? '鎖' : info.tree ? '木' : info.lattice ? '格子' : '分岐',
  }
}

export type Profile = ReturnType<typeof classify>

// Provisional difficulty proxies. These do not assert a proof or a human rating.
export function difficulty(profile: Profile, format: Format, features: number[], weights: number[]) {
  let knowledge = 3,
    reasoning = 3
  switch (profile.kind) {
    case 'chomp': {
      const known =
        profile.strategy === '鉤形' ||
        profile.strategy === '二列形' ||
        profile.form === '一列' ||
        (profile.form === '長方形' && (profile.symmetric || format === 'judge'))
      knowledge = known ? 1 : 4
      reasoning = known ? 1.5 : Math.min(5, profile.steps + new Set(profile.targets).size + 1)
      break
    }
    case 'nim':
      knowledge = profile.heaps <= 2 ? 1 : 2
      reasoning = Math.min(5, profile.heaps - 1 + profile.activeBits / 2)
      break
    case 'general':
      knowledge = profile.chain || profile.antichain || profile.root ? 1 : 3
      reasoning =
        profile.root && profile.strategy === '鎖'
          ? 1
          : Math.min(5, profile.width + profile.branching / 2)
      break
    case 'multi':
      knowledge = profile.strategy === '鎖の和' ? 2 : 4
      reasoning = Math.min(
        5,
        new Set(profile.heaps.map((h) => h.sg)).size + profile.heaps.filter((h) => !h.chain).length,
      )
      break
    case 'divisor':
      knowledge = profile.exponents.length
      reasoning = Math.min(5, profile.exponents.length + profile.ideal.length / 6)
  }
  if (['completion', 'all', 'sg', 'sum', 'piles'].includes(format))
    reasoning = Math.min(5, reasoning + 1)
  const style =
    knowledge <= 2 && reasoning <= 2 ? '知識型' : knowledge >= 3 && reasoning >= 4 ? '探索型' : '複合型'
  const next = [...features.slice(0, 4), reasoning, knowledge]
  const weighted = next.reduce((s, v, i) => s + v * weights[i]!, 0) / weights.reduce((a, b) => a + b)
  return { style, features: next, estimate: style === '知識型' ? Math.min(2, weighted) : weighted }
}
