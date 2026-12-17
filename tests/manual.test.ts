import { it, expect } from 'vitest'
import { Poset } from '../src/core/poset'
import {
  note,
  current,
  extend,
  createTree,
  write,
  mark,
  prune,
  undo,
  redo,
  go,
  bookmark,
  validateTree,
} from '../src/puzzle/manual'
const p = new Poset({ nodes: ['a', 'b', 'c', 'd'], relations: [['a', 'c']] })
it('keeps sibling routes, shares exact positions only, and replays every saved edge', () => {
  const start = createTree(p)
  const left = extend(start, p, 'b')!
  const leaf = bookmark(
    mark(write(extend(left, p, 'c')!, { pn: 'P', sg: '9', text: '自分の仮説' }), 'a', '候補'),
  )
  expect(current(redo(undo(leaf)))).toEqual(current(leaf))
  const right = extend(go(leaf, 0), p, 'c')!
  expect(note(right).text).toBe('')
  const other = extend(right, p, 'b')!
  expect(other.nodes.length).toBe(5)
  expect(current(other).mask).toBe(current(leaf).mask)
  expect(note(other)).toEqual(note(leaf))
  expect(other.nodes[2]!.star).toBe(true)
  expect(undo(other).cursor).toBe(right.cursor)
  const kept = prune(other, left.cursor)
  expect(kept.nodes).toHaveLength(3)
  expect(note(kept).text).toBe('自分の仮説')
  expect(() => extend(kept, p, 'b')).toThrow()
  expect(() => validateTree(JSON.parse(JSON.stringify(kept)), p)).not.toThrow()
  expect(() => validateTree({ ...kept, cursor: 300 }, p)).toThrow()
  expect(() => validateTree({ ...kept, redo: [0] }, p)).toThrow()
  const broken = structuredClone(kept)
  broken.nodes[1]!.mask = '0'
  expect(() => validateTree(broken, p)).toThrow()
  expect(start.nodes).toHaveLength(1)
  expect(p.all).toBe(15n)
})
it('isolates definitions and does not infer labels from children or poison', () => {
  const poison = new Poset({ nodes: p.nodes, relations: [], poison: ['a'] })
  expect(extend(createTree(poison), poison, 'a')).toBeNull()
  expect(() => extend(createTree(p), poison, 'b')).toThrow()
  const leaf = write(extend(createTree(p), p, 'a')!, { pn: 'P', sg: '7' })
  expect(note(undo(leaf)).pn).toBe('')
  expect(note(undo(leaf)).sg).toBe('')
})
