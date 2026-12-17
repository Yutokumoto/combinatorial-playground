import { selection, numeric } from '../puzzle/answers'
import type { Question } from '../puzzle/types'
import { pretty } from './Board'

export function moves(q: Question, ids: string[]) {
  return ids.map((id) => pretty(q.game, id)).join('、') || '勝ち手なし'
}
export function ExpandedAnswer({
  q,
  value,
  set,
  disabled = false,
}: {
  q: Question
  value: string
  set: (s: string) => void
  disabled?: boolean
}) {
  if (q.format === 'all')
    return (
      <div className="multiAnswer">
        <button
          disabled={disabled}
          aria-pressed={value === '[]'}
          onClick={() => set(value === '[]' ? '' : '[]')}
        >
          勝ち手なし
        </button>
        <span>{value ? moves(q, selection(value)) : '駒を複数選べます'}</span>
      </div>
    )
  if (!numeric(q.format)) return null
  const count = q.format === 'piles' ? q.variants[0]!.board.piles!.length : 1
  const fields = Array.from({ length: count }, (_, i) => value.split(',')[i] ?? '')
  return (
    <div className="sgFields">
      {fields.map((n, i) => (
        <label key={i}>
          {count === 1 ? 'SG' : '山' + (i + 1)}
          <input
            disabled={disabled}
            inputMode="numeric"
            maxLength={3}
            pattern="[0-9]+"
            value={n}
            onChange={(e) => {
              const next = e.target.value
              if (/^\d*$/.test(next)) {
                fields[i] = next
                set(fields.join(','))
              }
            }}
          />
        </label>
      ))}
    </div>
  )
}

export function Breakdown({
  q,
  value,
  answers,
}: {
  q: Question
  value: string | null
  answers: string[]
}) {
  if (!value) return null
  if (q.format === 'piles')
    return (
      <p>
        {answers
          .map(
            (a, i) =>
              '山' +
              (i + 1) +
              ' ' +
              (Number(value.split(',')[i]) === Number(a) ? '○' : '×') +
              ' 正解 ' +
              a,
          )
          .join('　')}
      </p>
    )
  if (q.format !== 'all') return null
  const ids = selection(value)
  const list = (values: string[]) => (values.length ? moves(q, values) : 'なし')
  return (
    <div>
      正しく選択　{list(ids.filter((x) => answers.includes(x)))}
      <br />
      選び漏れ　{list(answers.filter((x) => !ids.includes(x)))}
      <br />
      誤選択　{list(ids.filter((x) => !answers.includes(x)))}
    </div>
  )
}
