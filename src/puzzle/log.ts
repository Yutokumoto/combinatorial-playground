import { valid } from './answers'
import { Poset } from '../core/poset'
import type { Entry, Session } from './session'
import { games, formats } from './types'

const key = 'playground.trials.v2'
// Stored results are for reporting only. Never send stored answers back to the solver.
function isEntry(e: Entry) {
  const q = e?.question
  if (
    !Array.isArray(q?.variants) ||
    !q.variants.length ||
    q.variants.length > 32 ||
    typeof q.rule !== 'string' ||
    typeof q.parameter !== 'string'
  )
    return false
  for (const v of q.variants) {
    const b = v.board
    if (typeof v.value !== 'string' || b.nodes.length > 64) return false
    const p = new Poset(b)
    if (b.piles) {
      if (
        !Array.isArray(b.piles) ||
        b.piles.length > 16 ||
        !b.piles.every(Array.isArray) ||
        p.mask(b.piles.flat()) !== p.all
      )
        return false
    }
    if (q.game === 'chomp' && b.nodes.some((id) => !/^([1-9]\d?),([1-9]\d?)$/.test(id))) return false
    if (
      b.dividend !== undefined &&
      (!Number.isInteger(b.dividend) || b.dividend < 1 || b.dividend > 360)
    )
      return false
  }
  if (e.answer !== null && (typeof e.answer !== 'string' || !valid(q, e.answer))) return false
  if (e.solution) {
    const a = e.solution.answers
    if (!Array.isArray(a) || !a.every((x) => typeof x === 'string')) return false
    if (
      q.format === 'all'
        ? !valid(q, JSON.stringify(a))
        : q.format === 'piles'
          ? !valid(q, a.join(','))
          : !a.every((x) => valid(q, x))
    )
      return false
  }
  return (
    games.includes(q?.game) &&
    formats.includes(q?.format) &&
    typeof q?.id === 'string' &&
    Number.isInteger(q.level) &&
    q.level >= 1 &&
    q.level <= 5 &&
    Number.isFinite(e.elapsed) &&
    e.elapsed >= 0 &&
    Number.isInteger(e.changes) &&
    ['correct', 'wrong', 'stop', 'time', 'skip'].includes(e.result)
  )
}

function read(key: string): Session[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (
    !Array.isArray(data) ||
    data.length > 100 ||
    !data.every(
      (s) =>
        s?.versions?.rules === 1 &&
        s.settings?.balance &&
        ['Practice', 'Rush', 'Survival'].includes(s.settings.mode) &&
        ['Mental', 'Analysis'].includes(s.settings.division) &&
        Array.isArray(s.entries) &&
        s.entries.every(isEntry),
    )
  )
    throw new Error('試遊記録の形式が不正です')
  return data
}
export function loadLogs() {
  return [...read(key), ...read('playground.trials.v1')]
}
export function saveLog(session: Session) {
  const logs = [session, ...read(key).filter((s) => s.id !== session.id)].slice(0, 100)
  localStorage.setItem(key, JSON.stringify(logs))
  return [...logs, ...read('playground.trials.v1')]
}

export function statistics(entries: Entry[]) {
  const answered = entries.filter((e) => e.result === 'correct' || e.result === 'wrong')
  const times = answered.map((e) => e.elapsed).sort((a, b) => a - b)
  const n = times.length
  const correct = answered.filter((e) => e.result === 'correct').length
  return {
    n,
    correct,
    accuracy: n ? Math.round((100 * correct) / n) : null,
    mean: n ? times.reduce((a, b) => a + b, 0) / n : null,
    median: n ? (times[Math.floor(n / 2)]! + times[Math.floor((n - 1) / 2)]!) / 2 : null,
    skips: entries.filter((e) => e.result === 'skip').length,
  }
}

function cell(value: unknown) {
  const raw = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')
  const safe = typeof value === 'string' && /^[\s]*[=+@\-\t\r\n]/.test(raw) ? "'" + raw : raw
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function csv(logs: Session[]) {
  const rows: unknown[][] = [
    [
      'session',
      'date',
      'player',
      'experience',
      'device',
      'mode',
      'division',
      'settings',
      'versions',
      'question',
      'generator',
      'seed',
      'game',
      'format',
      'level',
      'features',
      'estimate',
      'answer',
      'result',
      'ms',
      'waitMs',
      'trials',
      'hints',
      'changes',
      'delta',
      'end',
      'error',
      'finalWaitMs',
    ],
  ]
  for (const s of logs) {
    const t = s.settings
    for (const e of s.entries.length ? s.entries : [undefined]) {
      const q = e?.question
      rows.push([
        s.id,
        s.created,
        t.player,
        t.experience,
        s.device,
        t.mode,
        t.division,
        t,
        s.versions,
        q?.id,
        q?.generator,
        q?.seed,
        q?.game,
        q?.format,
        q?.level,
        e?.solution?.features,
        e?.solution?.estimate,
        e?.answer,
        e?.result,
        e?.elapsed,
        e?.wait,
        e?.trials,
        e?.hints,
        e?.changes,
        e?.delta,
        s.reason,
        s.error,
        s.finalWait,
      ])
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n')
}
export function download(name: string, value: unknown) {
  const isCSV = name.endsWith('.csv')
  const file = new Blob([isCSV ? String(value) : JSON.stringify(value, null, 2)], {
    type: isCSV ? 'text/csv;charset=utf-8' : 'application/json',
  })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const bookmarks = 'playground.review.v1'
export function loadBookmarks(): Entry[] {
  const items = JSON.parse(localStorage.getItem(bookmarks) ?? '[]')
  if (!Array.isArray(items) || !items.every(isEntry)) throw new Error('Invalid review')
  return items
}
export function bookmark(entry: Entry) {
  const rest = loadBookmarks().filter(
    (e) => JSON.stringify(e.question) !== JSON.stringify(entry.question),
  )
  localStorage.setItem(bookmarks, JSON.stringify([entry, ...rest]))
}
