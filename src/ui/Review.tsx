import { useEffect, useMemo, useState, useLayoutEffect } from 'react'
import { ExpandedAnswer, Breakdown, moves } from './Answer'
import { matches, valid, selection, toggle } from '../puzzle/answers'
import { Poset } from '../core/poset'
import { trial, type Entry } from '../puzzle/session'
import type { Inspection } from '../puzzle/review'
import { Board, pretty } from './Board'
import { label } from './labels'
import { loadBookmarks, bookmark } from '../puzzle/log'

function useInspection(question: Entry['question'], index: number, remaining: bigint) {
  const [state, set] = useState<{
    question: Entry['question']
    index: number
    remaining: bigint
    value: Inspection | null
  }>()
  useEffect(() => {
    let active = true
    const worker = new Worker(new URL('../puzzle/review.worker.ts', import.meta.url), { type: 'module' })
    function stop() {
      active = false
      clearTimeout(timer)
      worker.terminate()
    }
    function finish(value: Inspection | null) {
      if (active) set({ question, index, remaining, value })
      stop()
    }
    const timer = setTimeout(() => finish(null), 5000)
    worker.onmessage = ({ data }) => finish(data)
    worker.onerror = () => finish(null)
    worker.postMessage({ question, index, remaining })
    return stop
  }, [question, index, remaining])
  return state?.question === question && state.index === index && state.remaining === remaining
    ? state.value
    : undefined
}

export function Review({ entry, back }: { entry: Entry; back: () => void }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const q = entry.question
  const fill = q.format === 'completion'
  const [index, setIndex] = useState(0)
  const [history, setHistory] = useState<bigint[]>([])
  const [selected, select] = useState('')
  const [retry, setRetry] = useState(false)
  const [response, setResponse] = useState('')
  const [saved, setSaved] = useState('')
  const [poison, setPoison] = useState(false)
  const board = q.variants[index]!.board
  const game = useMemo(() => new Poset(board), [board])
  const remaining = history.at(-1) ?? game.all
  const info = useInspection(q, index, remaining)
  const display = (a: string) =>
    q.format === 'all'
      ? moves(q, selection(a))
      : q.format === 'judge'
        ? label(a as 'P' | 'N', '併記')
        : q.format === 'best'
          ? pretty(q.game, a)
          : a
  const mine = entry.answer
  function reset() {
    setHistory([])
    select('')
    setPoison(false)
  }
  function simulate() {
    const next = trial('Analysis', game, history, selected)
    if (next) setHistory(next)
    else setPoison(true)
    select('')
  }
  function save() {
    try {
      bookmark(entry)
      setSaved('復習に保存しました')
    } catch {
      setSaved('端末に保存できませんでした')
    }
  }
  const original = !history.length && !poison
  const candidate = q.format === 'best' ? selected : response
  return (
    <section className="review panel">
      <div className="actions">
        <button onClick={back}>一覧へ戻る</button>
        <button onClick={save}>復習に保存</button>
        <button
          onClick={() => {
            reset()
            setIndex(0)
            setRetry(!retry)
            setResponse('')
          }}
        >
          {retry ? '再挑戦を終了' : '正解を隠して再挑戦'}
        </button>
      </div>
      {saved && <p role="status">{saved}</p>}
      <h2>
        {label(q.game, '併記')} ・ {label(q.format, '一般')}
      </h2>
      <p>{q.rule}</p>
      {fill && (
        <>
          <strong>
            {q.parameter}（表示中：{q.variants[index]!.value}）
          </strong>
          <div className="answers">
            {q.variants.map(({ value }, i) => (
              <button
                key={value}
                className={!retry && info?.answers.includes(value) ? 'right' : ''}
                aria-pressed={i === index}
                onClick={() => {
                  reset()
                  setIndex(i)
                  if (retry) setResponse(value)
                }}
              >
                {value}
                {!retry && value === mine ? ' 自' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      <Board
        key={index}
        board={board}
        game={q.game}
        poset={game}
        selected={selected}
        marks={[]}
        remaining={remaining}
        select={retry && q.format === 'all' ? (id) => setResponse(toggle(response, id)) : select}
        chosen={q.format === 'all' && original ? selection(retry ? response : mine) : []}
        parameter={fill ? q : undefined}
        winners={retry || poison ? [] : (info?.current.wins ?? [])}
        mine={!retry && original && q.format === 'best' ? mine : null}
      />
      {!info && <p role="status">{info === null ? '未判定' : '解析中…'}</p>}
      {retry ? (
        <div>
          <p>再挑戦の結果は競技記録に含みません。</p>
          <ExpandedAnswer q={q} value={response} set={setResponse} />
          {q.format === 'judge' && (
            <div className="answers">
              {['N', 'P'].map((v) => (
                <button key={v} aria-pressed={response === v} onClick={() => setResponse(v)}>
                  {display(v)}
                </button>
              ))}
            </div>
          )}
          <button
            className="primary"
            disabled={!valid(q, candidate) || !info}
            onClick={() => {
              setResponse(candidate)
              setRetry(false)
              reset()
            }}
          >
            再解答を確定
          </button>
        </div>
      ) : (
        <>
          {info && (
            <div className="comparison">
              <p>
                自分の解答　{mine ? display(mine) : '未解答'}　／　正解　
                {q.format === 'all' ? moves(q, info.answers) : info.answers.map(display).join('、')}
              </p>
              <Breakdown q={q} value={mine} answers={info.answers} />
              {response && (
                <strong>
                  再解答　{display(response)} ・ {matches(q, response, info.answers) ? '正解' : '不正解'}
                </strong>
              )}
              <p>緑の輪は表示中の全勝ち手。「自」は出題時の解答です。</p>
            </div>
          )}
          <div className="actions">
            <button disabled={!selected || poison} onClick={simulate}>
              仮に取る
            </button>
            <button
              disabled={original}
              onClick={() => {
                if (!poison) setHistory(history.slice(0, -1))
                setPoison(false)
                select('')
              }}
            >
              戻す
            </button>
            <button
              onClick={() => {
                reset()
                setIndex(0)
              }}
            >
              リセット
            </button>
          </div>
          {poison ? (
            <p>毒を取って即敗北。遷移先はありません。</p>
          ) : (
            info && (
              <>
                <h3>
                  {original ? '出題盤面' : '仮想盤面'} ・ {info.current.pn} ・ Grundy数 {info.current.sg}
                </h3>
                {original && <p>構造・解法の目安　{info.profile.strategy}</p>}
                <p>全勝ち手　{info.current.wins.map((id) => pretty(q.game, id)).join('、') || 'なし'}</p>
                <table>
                  <thead>
                    <tr>
                      <th>着手</th>
                      <th>遷移先</th>
                      <th>Grundy数</th>
                    </tr>
                  </thead>
                  <tbody>
                    {info.current.options.map((o) => (
                      <tr key={o.id} className={info.current.wins.includes(o.id) ? 'right' : ''}>
                        <td>
                          <button onClick={() => select(o.id)} aria-pressed={selected === o.id}>
                            {pretty(q.game, o.id)}
                          </button>
                        </td>
                        <td>{o.kind === 'poison' ? '即敗北' : o.pn}</td>
                        <td>{o.kind === 'poison' ? '—' : o.sg}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )
          )}
        </>
      )}
    </section>
  )
}

export function SavedReviews({ open }: { open: (entry: Entry) => void }) {
  let entries: Entry[]
  try {
    entries = loadBookmarks()
  } catch {
    return <p>復習データを読み込めませんでした。</p>
  }
  return (
    <details>
      <summary>保存した復習（{entries.length}）</summary>
      {entries.map((e, i) => (
        <button key={i} onClick={() => open(e)}>
          {label(e.question.game, '一般')} ・ {e.question.id}
        </button>
      ))}
    </details>
  )
}
