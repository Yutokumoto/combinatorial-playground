import { Poset } from '../core/poset'
import { analyze } from '../analysis/solver'
import { verify } from './generator'
import { classify } from './classification'
import type { Question } from './types'

export interface ReviewRequest {
  question: Question
  index: number
  remaining: bigint
}

// Only run in the post-game worker. Never trust a saved solution.
export function inspect({ question: q, index, remaining }: ReviewRequest) {
  const original = verify(q, q.format, 100000)
  if (!original) return null
  const board = q.variants[index]!.board
  const order = new Poset(board)
  const current = analyze(order, remaining)
  if (current.status !== 'complete') return null
  const profile = classify(q.game, board, remaining === order.all ? current.wins : [])
  return { answers: original.answers, current, profile }
}
export type Inspection = NonNullable<ReturnType<typeof inspect>>
