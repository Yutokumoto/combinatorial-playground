import { Poset } from '../core/poset'
import { candidates, supports } from './answers'
import { analyze, grundy } from '../analysis/solver'
import { classify, keys, difficulty, type Profile } from './classification'
import { chompPool } from './pool'
import { build, seeded, chomp } from './boards'
import { games, type Format, type Shape, type Question, type RequestSpec, type Solution } from './types'

/** Never keep a subset of the candidates when any analysis is incomplete. */
export function verify(shape: Shape, format: Format, limit = 10000) {
  const { variants } = shape
  if (format === 'completion' ? variants.length < 2 : variants.length !== 1) return
  const answers: string[] = []
  let wins: string[] = []
  let size = 0,
    branches = 0,
    edges = 0
  for (const { value, board } of variants) {
    const game = new Poset(board)
    const result = analyze(game, game.all, limit)
    if (result.status !== 'complete') return
    if (format !== 'completion') wins = result.wins
    size = Math.max(size, game.nodes.length)
    branches = Math.max(branches, result.options.filter((o) => o.kind === 'safe').length)
    edges = Math.max(edges, game.covers.length)
    if (format === 'completion') {
      if (result.pn === 'P') answers.push(value)
    } else if (format === 'judge') answers.push(result.pn)
    else if (format === 'sg') {
      if (board.piles) return
      answers.push(String(result.sg))
    } else if (format === 'piles' || format === 'sum') {
      if (!board.piles || board.piles.length < 2 || game.mask(board.piles.flat()) !== game.all) return
      let xor = 0
      for (const heap of board.piles) {
        const mask = game.mask(heap)
        if (heap.some((id) => game.up(game.bit(id)) & ~mask)) return
        const sg = grundy(game, mask | game.fixed, limit)
        if (sg === 'unknown') return
        xor ^= sg
        if (format === 'piles') answers.push(String(sg))
      }
      if (xor !== result.sg) return
      if (format === 'sum') answers.push(String(xor))
    } else answers.push(...result.wins)
  }
  if (format !== 'all' && !answers.length) return
  const scale = (x: number) => Math.min(5, Math.max(1, x))
  // Provisional structural proxies. Judge difficulty must not encode the actual P/N answer.
  const choices = format === 'completion' ? variants.length : branches
  const features = [
    scale(size / 3),
    scale(choices / 2),
    scale(edges / 3),
    format === 'judge' ? 3 : scale(choices / Math.max(1, answers.length)),
    scale(Math.log2(size * variants.length)),
    scale(1 + edges / 5 + (format === 'completion' ? 1 : 0)),
  ]
  return { answers, features, wins }
}

function identifier(key: string) {
  let hash = 2166136261
  for (const c of key) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619)
  return 'p2-' + (hash >>> 0).toString(36)
}

function diversity(profile: Profile, past: Profile[]) {
  const last = past.at(-1)
  const shared = (p: Profile) => p.targets.some((t) => profile.targets.includes(t))
  const same = (p: Profile) => p.strategy === profile.strategy && p.strategy !== '多段形'
  return (
    (last && shared(last) ? 8 : 0) +
    (last && same(last) ? 1.5 : 0) +
    past.filter(shared).length * 1.1 +
    past.filter(same).length * 0.12
  )
}

export function generate(req: RequestSpec, maxAttempts = 64) {
  const { level, seed, weights, mode } = req
  if (
    !Number.isInteger(level) ||
    level < 1 ||
    level > 5 ||
    weights.length !== 6 ||
    !weights.some(Boolean) ||
    weights.some((w) => !Number.isFinite(w) || w < 0)
  )
    throw new Error('設定が不正です')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('無効なシード')
  const random = seeded(seed)
  const eligible = games.filter((g) => supports(g, req.format))
  const game = req.game === 'mixed' ? eligible[random(eligible.length)]! : req.game
  if (!supports(game, req.format)) throw new Error('このゲームでは選択した問題形式を利用できません')
  const trivial = game === 'general' && req.structure === 'Rooted' && !req.rootPoison
  const list = candidates(game, mode === 'Practice').filter((f) => !trivial || f !== 'judge')
  const format = req.format === 'mixed' ? list[random(list.length)]! : req.format
  if (trivial && (format === 'completion' || (format === 'judge' && mode !== 'Practice')))
    throw new Error('毒なし Rooted は必ず必勝です。勝ち手問題か毒ありを選択してください。')
  const target = random(2) ? 'N' : 'P'
  const preferFull =
    game === 'divisor' &&
    random(2) === 1 &&
    !(target === 'P' && (format === 'judge' || (format === 'all' && !req.onlyN)))
  const used = new Set<string>()
  const past: Profile[] = []
  for (const { question: q, profile } of req.history ?? []) {
    if (q.game !== game) continue
    used.add(keys(game, q).canonical)
    if (game === 'divisor' || game === 'general') {
      past.push(profile ?? classify(game, q.variants[0]!.board, []))
      continue
    }
    if (game !== 'chomp' || !['all', 'best'].includes(q.format)) continue
    // Previously reserved questions stay private. Recompute their targets here
    // until the previous submission has supplied its profile.
    if (profile) past.push(profile)
    else {
      const result = verify(q, q.format)
      if (result) past.push(classify(game, q.variants[0]!.board, result.wins))
    }
  }
  let best: { question: Question; solution: Solution; cost: number } | undefined
  const tried = new Set<string>()
  for (let i = 1; i <= Math.min(maxAttempts, 64); i++) {
    const shape = build(game, level, format === 'completion', random, req, i > 12)
    const pooled = game === 'chomp' && format !== 'completion' && i % 4 === 3
    if (pooled) {
      const candidates = level <= 2 ? chompPool.slice(0, 8) : chompPool.slice(8)
      const [lengths] = candidates[(seed + Math.floor(i / 4)) % candidates.length]!
      shape.variants = [{ value: '', board: chomp(lengths) }]
    }
    const { canonical } = keys(game, shape)
    if (tried.has(canonical)) continue
    tried.add(canonical)
    const id = identifier(format + canonical)
    const repeat = used.has(canonical) || req.recent.includes(id)
    if (repeat && mode === 'Rush') continue
    const board = shape.variants[0]!.board
    if (game === 'general') {
      const order = new Poset(board)
      if (
        board.nodes.includes('R') &&
        !shape.variants.every((v) => {
          const candidate = new Poset(v.board)
          return candidate.up(candidate.bit('R')) === candidate.all
        })
      )
        continue
      if (
        !order.poison &&
        format === 'judge' &&
        mode !== 'Practice' &&
        board.nodes.some((x) => order.up(order.bit(x)) === order.all)
      )
        continue
    }
    const result = verify(shape, format)
    if (!result || (format === 'all' && req.onlyN && !result.wins.length)) continue
    const profile = classify(game, board, result.wins)
    const model = difficulty(profile, format, result.features, weights)
    let variety = 0
    if (profile.kind === 'divisor') {
      const similar = past.filter(
        (p) =>
          p.kind === 'divisor' &&
          p.components === profile.components &&
          p.exponents.map((x) => x[1]).join() === profile.exponents.map((x) => x[1]).join() &&
          p.winningFactors.length === profile.winningFactors.length,
      )
      variety =
        similar.length * 0.35 +
        (profile.initial === preferFull ||
        req.divisorStage === 'initial' ||
        req.divisorStage === 'middle'
          ? 0
          : 6)
    }
    if (profile.kind === 'general' && profile.rooted) {
      const root = profile.rooted,
        last = past.at(-1)
      variety =
        past.filter((p) => p.kind === 'general' && p.rooted?.family === root.family).length * 0.35 +
        (last?.kind === 'general' && last.rooted?.family === root.family ? 1 : 0)
    }
    const cost =
      variety +
      Math.abs(level - model.estimate) +
      (repeat ? 100 : 0) +
      ((format === 'judge' || (format === 'all' && !req.onlyN)) &&
      target !== (result.wins.length ? 'N' : 'P')
        ? 5
        : 0) +
      (game === 'chomp' && (format === 'best' || format === 'all') ? diversity(profile, past) : 0)
    if (!best || cost < best.cost) {
      const question = {
        ...shape,
        game,
        format,
        seed,
        level,
        generator: pooled ? 'chomp-pool-v2' : 'v3-' + game,
        id,
      }
      best = { cost, question, solution: { ...model, answers: result.answers, profile, attempts: i } }
    }
    if (best.cost < 0.55 || (i >= 8 && best.cost < 2.5) || (i >= 16 && best.cost < 5)) break
  }
  if (!best)
    throw new Error('未出題の検証済み問題が不足しました。ゲームや難易度を変えてお試しください。')
  return best
}
