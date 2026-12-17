import { useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { csv, download, statistics } from '../puzzle/log'
import type { Session, Entry } from '../puzzle/session'
import { label, levels } from './labels'
import { comparison, summary } from '../puzzle/records'
import { selection } from '../puzzle/answers'
import { moves } from './Answer'
import { answers } from './Play'
import { pretty, Thumbnail } from './Board'
import { Review, SavedReviews } from './Review'

const end = {
  time: 'タイムアップ',
  lives: 'ライフ終了',
  stop: 'プレイ終了',
  shortage: '問題の準備に失敗しました',
  cancel: '計算を中止しました',
}
const status = { correct: '正解', wrong: '不正解', skip: 'スキップ', stop: '中断', time: '時間切れ' }
const seconds = (n: number | null) => (n === null ? '—' : (n / 1000).toFixed(2) + '秒')
const rate = (n: number | null) => (n === null ? '—' : n + '%')
function Performance({ s, logs }: { s: Session; logs: Session[] }) {
  const { wrong, peak, median, level, groups } = summary(s)
  const record = comparison(s, logs)
  const best = record?.best
  return (
    <>
      <p>
        誤答 {wrong} ・ 最高 {peak} コンボ ・ 中央値 {seconds(median)} ・ 到達 Lv.{level ?? '—'}
      </p>
      {record && (
        <div className="personal">
          <strong>
            {best?.id === s.id
              ? best.previous === null
                ? '初記録'
                : '自己ベスト更新！ 前回 ' + best.previous + ' 点'
              : best
                ? '自己ベスト ' + best.score + ' 点'
                : '同条件の記録'}
          </strong>
          <details>
            <summary>同じ条件の推移（{record.runs.length}回）</summary>
            <p>
              {s.settings.mode} ・ {label(s.settings.game, '一般')} ・ {label(s.settings.format, '一般')}{' '}
              ・ {s.settings.division} ・ 開始 Lv.{s.settings.balance.initial}
            </p>
            {record.runs.map((r) => (
              <p key={r.id}>
                {new Date(r.created).toLocaleString('ja-JP')}　{r.score} 点 ／ {rate(r.accuracy)} ／ 平均{' '}
                {seconds(r.mean)} ／ 中央値 {seconds(r.median)}
              </p>
            ))}
          </details>
        </div>
      )}
      <details>
        <summary>ゲーム・形式ごとの成績</summary>
        {groups.map((g) => (
          <p key={g.key}>
            {label(g.key as Parameters<typeof label>[0], '一般')}　{g.correct}/{g.n} 問 ・{' '}
            {rate(g.accuracy)} ・ 平均 {seconds(g.mean)} ・ スキップ {g.skips}
          </p>
        ))}
      </details>
    </>
  )
}
export function Results({
  s,
  replay,
  back,
  logs,
}: {
  s: Session
  replay?: () => void
  back: () => void
  logs: Session[]
}) {
  const [review, open] = useState<Entry>()
  const [filter, setFilter] = useState('all')
  const [min, setMin] = useState(0)
  if (!s.reason) return null
  if (review) return <Review entry={review} back={() => open(undefined)} />
  const stats = statistics(s.entries)
  return (
    <section className="panel result">
      <div className="eyebrow">
        {s.settings.mode} / {s.settings.division}
      </div>
      <h1>{end[s.reason!]}</h1>
      {s.error && <p role="alert">{s.error} ・ この回は競技記録の対象外です。</p>}
      <h2>
        {s.score} 点 ・ {s.correct} 問正解
      </h2>
      <p>
        正答率 {rate(stats.accuracy)}　平均 {seconds(stats.mean)}　スキップ {stats.skips} 回
      </p>
      <Performance s={s} logs={logs} />
      <div className="actions">
        <button onClick={back}>{replay ? '設定に戻る' : '履歴に戻る'}</button>
        {replay && (
          <button className="primary" onClick={replay}>
            <RotateCcw size={17} />
            もう一度
          </button>
        )}
      </div>
      <h3>解答の振り返り</h3>
      <div className="actions">
        <select aria-label="判定で絞り込み" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">全問題</option>
          {Object.entries(status).map(([key, value]) => (
            <option key={key} value={key}>
              {value}
            </option>
          ))}
        </select>
        <label>
          解答時間（秒以上）
          <input
            type="number"
            min="0"
            step=".1"
            value={min || ''}
            onChange={(e) => setMin(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {['問題', '判定', '解答', '正解', '時間', '得点'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.entries.map(
              (e, i) =>
                (filter === 'all' || e.result === filter) &&
                e.elapsed >= min * 1000 && (
                  <tr key={i}>
                    <td>
                      <button
                        className="openReview"
                        onClick={() => open(e)}
                        aria-label={'第' + (i + 1) + '問の詳細レビュー'}
                      >
                        <Thumbnail game={e.question.game} board={e.question.variants[0]!.board} />
                        {i + 1}. {label(e.question.game, s.settings.terms)}
                      </button>
                    </td>
                    <td>{status[e.result]}</td>
                    <td>
                      {e.answer === null
                        ? '—'
                        : e.question.format === 'judge'
                          ? label(e.answer as 'N' | 'P', s.settings.terms)
                          : e.question.format === 'best'
                            ? pretty(e.question.game, e.answer)
                            : e.question.format === 'all'
                              ? moves(e.question, selection(e.answer))
                              : e.answer}
                    </td>
                    <td>{replay ? (answers(e, s) ?? '詳細で再解析') : '詳細で再解析'}</td>
                    <td>{seconds(e.elapsed)}</td>
                    <td>{e.delta}</td>
                  </tr>
                ),
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

const groups: Record<string, (e: Entry, s: Session) => string> = {
  ゲーム: (e) => label(e.question.game, '一般'),
  難易度: (e) => levels[e.question.level - 1]!,
  部門: (_, s) => s.settings.division,
  形式: (e) => label(e.question.format, '一般'),
  問題別: (e) => label(e.question.game, '一般') + ' ' + e.question.id,
  モード: (_, s) => s.settings.mode,
}
export function Logs({ logs }: { logs: Session[] }) {
  const [group, set] = useState('ゲーム')
  const [selected, choose] = useState<Session>()
  const [saved, open] = useState<Entry>()
  if (saved) return <Review entry={saved} back={() => open(undefined)} />
  if (selected) return <Results logs={logs} s={selected} back={() => choose(undefined)} />
  const by = new Map<string, Entry[]>()
  for (const s of logs)
    for (const e of s.entries) {
      const key = groups[group]!(e, s)
      if (!by.has(key)) by.set(key, [])
      by.get(key)!.push(e)
    }
  return (
    <section className="panel result">
      <h2>試遊記録</h2>
      <SavedReviews open={open} />
      <details>
        <summary>過去の盤面を振り返る</summary>
        {logs
          .filter((s) => s.reason)
          .map((s) => (
            <button key={s.id} onClick={() => choose(s)}>
              {new Date(s.created).toLocaleString('ja-JP')} ・ {s.settings.mode} ・ {s.entries.length}問
              ・ {s.score}点
            </button>
          ))}
      </details>
      <p>新版の直近100回と旧履歴をこの端末に保存。正答率と時間は解答を確定した問題のみ集計します。</p>
      <p>
        {logs.length} セッション　問題不足・計算エラー{' '}
        {logs.filter((s) => s.reason === 'shortage').length} 回
      </p>
      <div className="actions">
        <select aria-label="集計単位" value={group} onChange={(e) => set(e.target.value)}>
          {Object.keys(groups).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button onClick={() => download('playtest.json', logs)}>
          <Download size={16} />
          JSON
        </button>
        <button onClick={() => download('playtest.csv', csv(logs))}>
          <Download size={16} />
          CSV
        </button>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[group, '正解 / 解答', '正答率', '平均', '中央値', 'スキップ', '選び直し'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...by].map(([key, entries]) => {
              const a = statistics(entries)
              return (
                <tr key={key}>
                  <td>{key}</td>
                  <td>
                    {a.correct} / {a.n}
                  </td>
                  <td>{rate(a.accuracy)}</td>
                  <td>{seconds(a.mean)}</td>
                  <td>{seconds(a.median)}</td>
                  <td>{a.skips}</td>
                  <td>{entries.reduce((n, e) => n + e.changes, 0)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
