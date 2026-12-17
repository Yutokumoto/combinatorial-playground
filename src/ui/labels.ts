import type { Setup, Terms } from '../puzzle/types'
const names = {
  mixed: ['おまかせ', 'Mix'],
  nim: ['石取り', 'Nim'],
  chomp: ['チョコ取り', 'Chomp'],
  general: ['つながる駒', 'General Poset'],
  multi: ['複数の山', 'Multi-Poset'],
  divisor: ['倍数取り', 'Divisor Game'],
  judge: ['勝敗予想', 'P/N'],
  best: ['勝ち手', 'Best Move'],
  all: ['全勝ち手', 'All Moves'],
  sg: ['単一のGrundy数', 'SG'],
  sum: ['直和のGrundy数', 'SG 全体'],
  piles: ['各山のGrundy数', 'SG 各山'],
  completion: ['穴埋め', '補完'],
  Mental: ['頭の中で', 'Mental'],
  Analysis: ['試して考える', 'Analysis'],
  P: ['必敗', 'P'],
  N: ['必勝', 'N'],
} as const
export function label(key: keyof typeof names, terms: Terms) {
  const [plain, math] = names[key]
  return terms === '数学' ? math : terms === '一般' ? plain : plain + ' (' + math + ')'
}
export const gameList: Setup['game'][] = ['mixed', 'nim', 'chomp', 'general', 'multi', 'divisor']
export const modes = ['Practice', 'Rush', 'Survival'] as const
export const levels = ['入門', '初級', '中級', '上級', '達人']
