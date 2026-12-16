import type { Entry, Session } from './session'
import { games, formats } from './types'

const key = 'playground.trials.v1'
// Stored results are for reporting only. Never send stored answers back to the solver.
function isEntry(e: Entry) {
  const q = e?.question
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

export function loadLogs(): Session[] {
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
export function saveLog(session: Session) {
  const logs = [session, ...loadLogs().filter((s) => s.id !== session.id)].slice(0, 100)
  localStorage.setItem(key, JSON.stringify(logs))
  return logs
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
