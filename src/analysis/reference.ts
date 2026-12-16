import type { Definition } from '../core/poset'

/**
 * Small-board oracle for valid definitions and reachable positions.
 * Follow raw edges on every move. No bitsets, closure, fixed region, XOR or
 * optimized solver code. Poison losses have no child in the mex recurrence.
 */
export function reference(def: Definition, remaining = def.nodes) {
  if (def.nodes.length > 12) throw new RangeError('Reference is limited to 12 nodes')
  const poison = new Set(def.poison)
  const memo = new Map<string, { sg: number; pn: 'P' | 'N'; wins: string[] }>()

  function visit(board: readonly string[]) {
    const key = JSON.stringify(board)
    const cached = memo.get(key)
    if (cached) return cached
    const wins: string[] = []
    const options: number[] = []
    for (const x of board) {
      const removed = new Set([x])
      for (const lower of removed) {
        for (const [from, to] of def.relations) {
          if (lower === from && board.includes(to)) removed.add(to)
        }
      }
      if ([...removed].some((id) => poison.has(id))) continue
      const child = visit(board.filter((id) => !removed.has(id)))
      if (child.pn === 'P') wins.push(x)
      options.push(child.sg)
    }
    let sg = 0
    while (options.includes(sg)) sg++
    const pn: 'P' | 'N' = wins.length ? 'N' : 'P'
    const result = { sg, pn, wins }
    memo.set(key, result)
    return result
  }
  return visit(remaining)
}
