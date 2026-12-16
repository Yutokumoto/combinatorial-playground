import { useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { csv, download, statistics } from '../puzzle/log'
import type { Session, Entry } from '../puzzle/session'
import { label, levels } from './labels'
import { answers } from './Play'
import { pretty } from './Board'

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
export function Results({ s, replay, back }: { s: Session; replay: () => void; back: () => void }) {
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
      <div className="actions">
        <button onClick={back}>設定に戻る</button>
        <button className="primary" onClick={replay}>
          <RotateCcw size={17} />
          もう一度
        </button>
      </div>
      <h3>解答の振り返り</h3>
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
            {s.entries.map((e, i) => (
              <tr key={i}>
                <td>
                  {i + 1}. {label(e.question.game, s.settings.terms)}
                </td>
                <td>{status[e.result]}</td>
                <td>
                  {e.answer === null
                    ? '—'
                    : e.question.format === 'judge'
                      ? label(e.answer as 'N' | 'P', s.settings.terms)
                      : e.question.format === 'best'
                        ? pretty(e.question.game, e.answer)
                        : e.answer}
                </td>
                <td>{answers(e, s) ?? '—'}</td>
                <td>{seconds(e.elapsed)}</td>
                <td>{e.delta}</td>
              </tr>
            ))}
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
      <p>この端末の直近100回まで保存。正答率と時間は解答を確定した問題のみ集計します。</p>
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
