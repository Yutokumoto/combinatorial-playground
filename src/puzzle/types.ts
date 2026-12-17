import type { Definition } from '../core/poset'

export const games = ['nim', 'chomp', 'general', 'multi', 'divisor'] as const
export const formats = ['judge', 'best', 'completion', 'all', 'sg', 'sum', 'piles'] as const
export type Game = (typeof games)[number]
export type Format = (typeof formats)[number]
export type Mode = 'Practice' | 'Rush' | 'Survival'
export type Division = 'Mental' | 'Analysis'
export type Terms = '一般' | '併記' | '数学'
export interface Preferences {
  structure?: 'Random' | 'Rooted' | 'Mixed'
  rootPoison?: boolean
  instant?: boolean
  onlyN?: boolean
  divisorStage?: 'initial' | 'middle' | 'mixed'
}
export const presets = {
  Blitz: { seconds: 60, lives: 0 },
  Standard: { seconds: 120, lives: 3 },
  Marathon: { seconds: 300, lives: 5 },
}
export type RushSettings = {
  preset: keyof typeof presets | 'Custom'
  seconds: number
  lives: number
  fixed: boolean
}
export interface Setup extends Preferences {
  rush?: RushSettings
  mode: Mode
  division: Division
  terms: Terms
  game: Game | 'mixed'
  format: Format | 'mixed'
  player: string
  experience: string
  balance: Balance
}
export interface Balance {
  seconds: number
  lives: number
  base: number
  penalty: number
  bonus: number
  cap: number
  interval: number
  initial: number
  weights: Record<Division, number[]>
}
export const defaults: Balance = {
  seconds: 120,
  lives: 3,
  base: 100,
  penalty: 150,
  bonus: 10,
  cap: 10,
  interval: 5,
  initial: 1,
  weights: { Mental: [10, 10, 20, 15, 10, 35], Analysis: [15, 20, 20, 15, 25, 5] },
}
export const initial: Setup = {
  mode: 'Practice',
  structure: 'Mixed',
  rootPoison: true,
  instant: false,
  onlyN: false,
  divisorStage: 'mixed',
  division: 'Mental',
  terms: '一般',
  game: 'mixed',
  format: 'mixed',
  player: '',
  experience: '未回答',
  balance: defaults,
}
export type Board = Definition & { piles?: string[][]; dividend?: number }
export interface Variant {
  value: string
  board: Board
}
export interface Shape {
  variants: Variant[]
  parameter: string
  rule: string
}
export interface Question extends Shape {
  id: string
  generator: string
  seed: number
  game: Game
  format: Format
  level: number
}
export interface Solution {
  answers: string[]
  features: number[]
  estimate: number
  attempts: number
  profile?: import('./classification').Profile
  style?: string
}
export interface RequestSpec extends Preferences {
  history?: { question: Question; profile?: import('./classification').Profile }[]
  seed: number
  level: number
  game: Setup['game']
  format: Setup['format']
  mode: Mode
  weights: number[]
  recent: string[]
}
