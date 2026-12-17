import type { Session, Entry } from './session'
import { statistics } from './log'

export function competitionKey(s: Session) {
  const { settings: t, versions: v } = s
  const b = t.balance
  const rush = t.mode === 'Rush'
  if (
    !(
      (rush && ['time', 'lives'].includes(s.reason ?? '')) ||
      (t.mode === 'Survival' && s.reason === 'lives')
    ) ||
    !s.entries.length ||
    v.scoring !== 2 ||
    !t.game ||
    !t.format
  )
    return null
  return JSON.stringify([
    t.game,
    t.format,
    t.division,
    t.mode,
    b.initial,
    rush ? (t.rush?.fixed ? 'fixed' : 3) : b.interval,
    rush ? b.seconds : null,
    b.lives,
    t.game === 'general' ? [t.structure, t.structure !== 'Random' && t.rootPoison] : null,
    t.game === 'divisor' && t.divisorStage,
    t.format === 'all' && !!t.onlyN,
    !!t.instant,
    b.base,
    b.penalty,
    b.bonus,
    b.cap,
    b.weights?.[t.division],
    v.generator,
    v.difficulty,
    v.scoring,
    v.rules,
  ])
}
export function summary(s: Session) {
  const stats = statistics(s.entries)
  let peak = 0,
    combo = 0
  const groups = new Map<string, Entry[]>()
  for (const e of s.entries) {
    combo = e.result === 'correct' ? combo + 1 : 0
    peak = Math.max(peak, combo)
    for (const k of [e.question.game, e.question.format]) {
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k)!.push(e)
    }
  }
  return {
    ...stats,
    score: s.score,
    level: s.level,
    created: s.created,
    id: s.id,
    wrong: stats.n - stats.correct,
    peak,
    groups: [...groups].map(([key, entries]) => ({ key, ...statistics(entries) })),
  }
}
const pbKey = 'playground.best.v1'
type Best = { id: string; score: number; previous: number | null }
function bests(): Record<string, Best> {
  const map = JSON.parse(localStorage.getItem(pbKey) ?? '{}')
  if (
    !map ||
    typeof map !== 'object' ||
    Array.isArray(map) ||
    !Object.values(map).every(
      (v: any) =>
        v &&
        typeof v.id === 'string' &&
        Number.isFinite(v.score) &&
        (v.previous === null || Number.isFinite(v.previous)),
    )
  )
    throw Error('Invalid record')
  return map
}
export function keepBest(s: Session) {
  const key = competitionKey(s)
  if (!key) return
  const map = bests()
  const old = map[key]
  if (old && old.score >= s.score) return
  map[key] = { score: s.score, id: s.id, previous: old?.score ?? null }
  localStorage.setItem(pbKey, JSON.stringify(map))
}
export function comparison(s: Session, logs: Session[]) {
  const key = competitionKey(s)
  if (!key) return
  const runs = logs.filter((x) => competitionKey(x) === key)
  let best: Best | undefined
  try {
    best = bests()[key]
  } catch {
    return
  }
  return { best, runs: runs.map(summary) }
}
