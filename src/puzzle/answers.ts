import type { Game, Format, Question, Setup } from './types'

export function supports(game: Setup['game'], format: Setup['format']) {
  if (game === 'mixed') return true
  const multi = game === 'multi' || game === 'nim'
  if (format === 'piles' || format === 'sum') return multi
  return format !== 'sg' || !multi
}
export function candidates(game: Game, practice: boolean): Format[] {
  const list: Format[] = ['judge', 'best', 'all', 'sg', 'sum']
  if (practice) list.push('piles')
  return list.filter((f) => supports(game, f))
}
export function numeric(f: Format) {
  return f === 'sg' || f === 'sum' || f === 'piles'
}
// Preserve the original string log field. [] is an explicit answer, null is a skip.
export function selection(value: string | null): string[] {
  if (!value) return []
  try {
    const ids: unknown = JSON.parse(value)
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) return ids
  } catch {}
  return []
}
export function toggle(value: string, id: string) {
  const ids = selection(value)
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
  return next.length ? JSON.stringify(next) : ''
}
export const natural = (value: string) => /^\d+$/.test(value) && Number.isSafeInteger(Number(value))
export function valid(q: Question, value: string) {
  const b = q.variants[0]!.board
  if (q.format === 'all') {
    const ids = selection(value)
    return (
      value === JSON.stringify(ids) &&
      ids.length === new Set(ids).size &&
      ids.every((id) => b.nodes.includes(id))
    )
  }
  if (numeric(q.format)) {
    const fields = value.split(',')
    return fields.length === (q.format === 'piles' ? b.piles?.length : 1) && fields.every(natural)
  }
  if (q.format === 'judge') return value === 'P' || value === 'N'
  if (q.format === 'best') return b.nodes.includes(value)
  return q.variants.some((v) => v.value === value)
}
export function matches(q: Question, answer: string, correct: string[]) {
  if (!valid(q, answer)) return false
  if (q.format === 'all') {
    const ids = selection(answer)
    return ids.length === correct.length && correct.every((id) => ids.includes(id))
  }
  if (numeric(q.format)) return answer.split(',').map(Number).join(',') === correct.join(',')
  return correct.includes(answer)
}
