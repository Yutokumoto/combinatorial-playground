import { verify } from './generator'
import { matches } from './answers'
import type { Challenge } from './catalog'

// Bundled only by challenge.worker. The fixed key is checked against a fresh exact solve.
const keys: Record<string, string[]> = {
  'rect-2x3': ['2,3'],
  'rect-4x4': ['2,2'],
  'rect-3x5': ['3,4'],
  'rect-4x6': ['2,3'],
  'rect-5x7': ['2,3'],
  'rect-6x6': ['2,2'],
  'step-a': ['P'],
  'step-b': ['N'],
  stairs: ['1,3', '2,2', '6,1'],
  deep: [],
  fork: ['1,3', '3,1'],
  mirror: ['1,3', '2,2', '3,1'],
  'nim-pairs': ['0:3', '3:3', '4:1'],
  'multi-five': ['3', '5'],
  'root-merge': ['C', 'D'],
  d72: ['12'],
}
export function certify(q: Challenge, limit = 10000) {
  const key = keys[q.rectangle ? q.id.replace(/-(best|all)$/, '') : q.id]
  const solved = verify(q, q.format, limit)
  if (!key || q.version !== 1 || !solved || JSON.stringify(key) !== JSON.stringify(solved.answers))
    throw Error('未判定のため出題できません')
  return (value: string) => matches(q, value, solved.answers)
}
