import { Poset } from '../core/poset'
import { analyze } from '../analysis/solver'
import { build, seeded } from './boards'
import {
  formats,
  games,
  type Format,
  type Shape,
  type Question,
  type RequestSpec,
  type Solution,
} from './types'

/** Never keep a subset of the candidates when any analysis is incomplete. */
export function verify(shape: Shape, format: Format, limit = 10000) {
  const { variants } = shape
  if (format === 'completion' ? variants.length < 2 : variants.length !== 1) return
  const answers: string[] = []
  let size = 0,
    branches = 0,
    edges = 0
  for (const { value, board } of variants) {
    const game = new Poset(board)
    const result = analyze(game, game.all, limit)
    if (result.status !== 'complete') return
    size = Math.max(size, game.nodes.length)
    branches = Math.max(branches, result.options.filter((o) => o.kind === 'safe').length)
    edges = Math.max(edges, game.covers.length)
    if (format === 'completion') {
      if (result.pn === 'P') answers.push(value)
    } else if (format === 'judge') answers.push(result.pn)
    else answers.push(...result.wins)
  }
  if (!answers.length) return
  const scale = (x: number) => Math.min(5, Math.max(1, x))
  // Provisional structural proxies. Judge difficulty must not encode the actual P/N answer.
  const choices = format === 'completion' ? variants.length : branches
  const features = [
    scale(size / 3),
    scale(choices / 2),
    scale(edges / 3),
    format === 'judge' ? 3 : scale(choices / answers.length),
    scale(Math.log2(size * variants.length)),
    scale(1 + edges / 5 + (format === 'completion' ? 1 : 0)),
  ]
  return { answers, features }
}

function identity(q: Omit<Question, 'id'>) {
  const { game, format, variants, parameter } = q
  const shapes = variants.map(({ board: b }) => {
    if (game === 'nim') return b.piles!.map((p) => p.length).sort((a, b) => a - b)
    if (game === 'chomp') {
      const xy = b.nodes
        .map((id) => id.split(',').reverse().join(','))
        .sort()
        .join(';')
      return [xy, [...b.nodes].sort().join(';')].sort()[0]
    }
    return [b.nodes, new Poset(b).covers]
  })
  const key = JSON.stringify([game, format, parameter, shapes])
  let hash = 2166136261
  for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619)
  return 'p1-' + (hash >>> 0).toString(36)
}

export function generate(req: RequestSpec, maxAttempts = 64) {
  const { level, seed, weights } = req
  const random = seeded(seed)
  const game = req.game === 'mixed' ? games[random(games.length)]! : req.game
  const format = req.format === 'mixed' ? formats[random(formats.length)]! : req.format
  const target = random(2) ? 'N' : 'P'
  const weight = weights.reduce((a, b) => a + b, 0)
  if (
    !Number.isInteger(level) ||
    level < 1 ||
    level > 5 ||
    weights.length !== 6 ||
    !weight ||
    weights.some((w) => !Number.isFinite(w) || w < 0)
  )
    throw new Error('設定が不正です')
  let best: { question: Question; solution: Solution; cost: number } | undefined
  for (let i = 1; i <= Math.min(64, maxAttempts); i++) {
    const shape = build(game, level, format === 'completion', random)
    const result = verify(shape, format)
    if (!result) continue
    const draft = { ...shape, game, format, seed, level, generator: 'seeded-' + game }
    const id = identity(draft)
    const estimate = result.features.reduce((s, v, j) => s + v * weights[j]!, 0) / weight
    const recent = req.recent.indexOf(id)
    const cost =
      Math.abs(level - estimate) +
      (recent < 0 ? 0 : 10 + recent) +
      (format === 'judge' && target !== result.answers[0] ? 5 : 0)
    if (!best || cost < best.cost)
      best = { cost, question: { ...draft, id }, solution: { ...result, estimate, attempts: i } }
    if (best.cost < 0.55 || (i >= 12 && best.cost < 5)) break
  }
  if (!best) throw new Error('指定条件で検証済みの問題を用意できませんでした')
  return best
}
