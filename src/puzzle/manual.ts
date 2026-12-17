import { move, stateKey } from '../core/game'
import type { Poset } from '../core/poset'

export type Mark = '候補' | '除外' | '目印'
export interface Note {
  pn: '' | 'P' | 'N'
  sg: string
  text: string
  marks: Record<string, Mark>
}
export type Branch = { id: number; parent: number | null; move: string; mask: string; star: boolean }
export type Tree = {
  board: string
  cursor: number
  next: number
  nodes: Branch[]
  redo: number[]
  notes: Record<string, Note>
}
export const emptyNote: Note = { pn: '', sg: '', text: '', marks: {} }
export const maxBranches = 512
export function createTree(p: Poset): Tree {
  return {
    board: stateKey(p),
    cursor: 0,
    next: 1,
    nodes: [{ id: 0, parent: null, move: '', mask: String(p.all), star: false }],
    redo: [],
    notes: {},
  }
}
export const current = (t: Tree) => t.nodes.find((n) => n.id === t.cursor)!
export const note = (t: Tree) => t.notes[current(t).mask] ?? emptyNote
export function write(t: Tree, patch: Partial<Note>): Tree {
  return { ...t, notes: { ...t.notes, [current(t).mask]: { ...note(t), ...patch } } }
}
export function mark(t: Tree, id: string, kind: Mark | null) {
  const marks = { ...note(t).marks }
  if (kind) marks[id] = kind
  else delete marks[id]
  return write(t, { marks })
}
export function go(t: Tree, cursor: number): Tree {
  if (!t.nodes.some((n) => n.id === cursor)) throw Error('未知の分岐')
  return { ...t, cursor, redo: [] }
}
export function extend(t: Tree, p: Poset, id: string): Tree | null {
  if (t.board !== stateKey(p)) throw Error('盤面が異なります')
  const parent = t.cursor
  const child = t.nodes.find((n) => n.parent === parent && n.move === id)
  if (child) return go(t, child.id)
  if (t.nodes.length >= maxBranches) throw Error('探索上限です。不要な分岐を削除してください。')
  const step = move(p, BigInt(current(t).mask), id)
  if (step.kind === 'poison') return null
  const node = { id: t.next, parent, move: id, mask: String(step.remaining), star: false }
  return { ...t, nodes: [...t.nodes, node], cursor: t.next, next: t.next + 1, redo: [] }
}
export function undo(t: Tree): Tree {
  const parent = current(t).parent
  return parent === null ? t : { ...t, cursor: parent, redo: [...t.redo, t.cursor] }
}
export function redo(t: Tree): Tree {
  const id = t.redo.at(-1)
  return id === undefined ? t : { ...t, cursor: id, redo: t.redo.slice(0, -1) }
}
export function bookmark(t: Tree): Tree {
  return { ...t, nodes: t.nodes.map((n) => (n.id === t.cursor ? { ...n, star: !n.star } : n)) }
}
export function prune(t: Tree, id: number): Tree {
  const parent = t.nodes.find((n) => n.id === id)?.parent
  if (parent == null) return t
  const gone = new Set([id])
  for (const n of t.nodes) if (n.parent !== null && gone.has(n.parent)) gone.add(n.id)
  const nodes = t.nodes.filter((n) => !gone.has(n.id))
  const kept = new Set(nodes.map((n) => n.mask))
  const notes = Object.fromEntries(Object.entries(t.notes).filter(([k]) => kept.has(k)))
  return { ...t, cursor: gone.has(t.cursor) ? parent : t.cursor, nodes, notes, redo: [] }
}

// The definition is fixed per tree. Decimal masks are exact within that namespace.
// Replay every edge before accepting a persisted cursor, mark or memo.
export function validateTree(t: Tree, p: Poset) {
  if (
    t.board !== stateKey(p) ||
    !Array.isArray(t.nodes) ||
    !t.nodes.length ||
    t.nodes.length > maxBranches ||
    !Array.isArray(t.redo) ||
    !Number.isSafeInteger(t.next)
  )
    throw Error('探索木が不正です')
  const map = new Map<number, Branch>()
  const states = new Set<string>()
  let last = -1
  for (const n of t.nodes) {
    if (
      !Number.isSafeInteger(n.id) ||
      n.id <= last ||
      n.id >= t.next ||
      typeof n.star !== 'boolean' ||
      typeof n.move !== 'string'
    )
      throw Error('分岐が不正です')
    if (last === -1) {
      if (n.id !== 0 || n.parent !== null || n.mask !== String(p.all) || n.move !== '')
        throw Error('初期局面が不正です')
    } else {
      const parent = map.get(n.parent!)
      if (!parent) throw Error('親局面が不正です')
      const step = move(p, BigInt(parent.mask), n.move)
      if (step.kind === 'poison' || String(step.remaining) !== n.mask) throw Error('着手が不正です')
    }
    last = n.id
    map.set(n.id, n)
    states.add(n.mask)
  }
  if (!map.has(t.cursor) || t.redo.length > t.nodes.length) throw Error('現在地が不正です')
  let from = t.cursor
  for (const id of [...t.redo].reverse()) {
    if (map.get(id)?.parent !== from) throw Error('履歴が不正です')
    from = id
  }
  for (const [mask, n] of Object.entries(t.notes)) {
    if (
      !states.has(mask) ||
      !['', 'P', 'N'].includes(n.pn) ||
      typeof n.text !== 'string' ||
      n.text.length > 2000 ||
      typeof n.sg !== 'string' ||
      !/^\d{0,4}$/.test(n.sg)
    )
      throw Error('手動記録が不正です')
    for (const [id, v] of Object.entries(n.marks))
      if (!(p.bit(id) & BigInt(mask)) || !['目印', '候補', '除外'].includes(v))
        throw Error('印が不正です')
  }
}
