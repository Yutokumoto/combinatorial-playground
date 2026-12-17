import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Heart, Lightbulb, Timer, Undo2 } from 'lucide-react'
import { ExpandedAnswer, Breakdown, moves } from './Answer'
import { numeric, valid, selection, toggle } from '../puzzle/answers'
import { Poset } from '../core/poset'
import { PuzzleQueue, type Ready } from '../puzzle/client'
import { record, trial, clock, type Session, type Entry } from '../puzzle/session'
import { label, levels } from './labels'
import { Board, pretty } from './Board'

export function answers(entry: Entry, session: Session) {
  const q = entry.question
  if (q.format === 'all' && entry.solution) return moves(q, entry.solution.answers)
  return entry.solution?.answers
    .map((a) =>
      q.format === 'judge'
        ? label(a as 'P' | 'N', session.settings.terms)
        : q.format === 'best'
          ? pretty(q.game, a)
          : a,
    )
    .join('、')
}

type Props = { session: Session; update: (s: Session) => void }
export function Play({ session: s, update }: Props) {
  const [queue] = useState(() => new PuzzleQueue(s))
  useEffect(() => () => queue.stop(), [queue])
  return <Turn key={s.entries.length} queue={queue} session={s} update={update} />
}

function Turn({ session: s, queue, update }: Props & { queue: PuzzleQueue }) {
  const t = s.settings
  const [ready, setReady] = useState<Ready | undefined>(() => queue.peek())
  const [practice, setPractice] = useState<Session>()
  const started = useRef(performance.now())

  const fail = (error: unknown) =>
    update({
      ...s,
      reason: 'shortage',
      error: String(error),
      finalWait: performance.now() - started.current,
    })
  useEffect(() => {
    queue
      .take(s)
      .then((item) => {
        if (!queue.cancelled) setReady(item)
      })
      .catch((error) => {
        if (!queue.cancelled) fail(error)
      })
  }, [])
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [practice, ready])
  if (practice) {
    const last = practice.entries.at(-1)!
    return (
      <section className="panel feedback">
        <h2>
          {last.result === 'correct' ? '正解！' : last.result === 'skip' ? 'スキップ' : 'もう一歩！'}
        </h2>
        <p>正解：{answers(last, practice)}</p>
        <p>
          {(last.elapsed / 1000).toFixed(1)} 秒 ・ {last.delta > 0 ? '+' : ''}
          {last.delta} 点
        </p>
        {last.solution && (
          <Breakdown q={last.question} value={last.answer} answers={last.solution.answers} />
        )}
        <button className="primary" onClick={() => update(practice)}>
          次の問題へ <ArrowRight />
        </button>
        <button className="link" onClick={() => update({ ...practice, reason: 'stop' })}>
          練習を終了
        </button>
      </section>
    )
  }
  if (!ready)
    return (
      <section className="panel feedback">
        <p role="status">問題を生成・検証しています…</p>
        <button
          onClick={() => {
            queue.stop()
            update({ ...s, reason: 'cancel', finalWait: performance.now() - started.current })
          }}
        >
          計算を中止
        </button>
      </section>
    )
  return (
    <Round
      session={s}
      ready={ready}
      started={started.current}
      fail={fail}
      update={(next) => {
        if (t.mode === 'Practice' && !next.reason) setPractice(next)
        else update(next)
      }}
    />
  )
}

function Round({
  session: s,
  ready,
  started,
  fail,
  update,
}: Props & { ready: Ready; started: number; fail: (e: unknown) => void }) {
  const t = s.settings
  const q = ready.question
  const previous = s.entries.at(-1)
  const [index, setIndex] = useState(0)
  const variant = q.variants[index]!
  const poset = useMemo(() => new Poset(variant.board), [variant])
  const [choice, choose] = useState('')
  const [selected, select] = useState('')
  const [testing, test] = useState(false)
  const [history, track] = useState<bigint[]>([])
  const [marks, mark] = useState<string[]>([])
  const [poison, lost] = useState(false)
  const [trials, count] = useState(0)
  const [changes, change] = useState(0)
  const [hint, setHint] = useState('')
  const [hintStage, setStage] = useState(0)
  const [remaining, tick] = useState(s.remaining)
  const shown = useRef(0)
  const locked = useRef(false)
  const term = (key: Parameters<typeof label>[0]) => label(key, t.terms)
  const fill = q.format === 'completion'
  const best = q.format === 'best'

  async function finish(answer: string | null, stop = false) {
    if (locked.current) return
    locked.current = true
    const now = performance.now()
    const attempt = {
      question: q,
      shown: shown.current,
      wait: shown.current - started,
      now,
      answer,
      stop,
      trials,
      hints: hintStage,
      changes,
    }
    try {
      const solution = stop || !clock(s, shown.current, now) ? undefined : await ready.submit()
      update(record(s, attempt, solution))
    } catch (e) {
      fail(e)
    }
  }
  useLayoutEffect(() => {
    shown.current = performance.now()
  }, [])
  const expire = useEffectEvent(() => void finish(null))
  useEffect(() => {
    if (t.mode !== 'Rush') return
    const id = setInterval(() => {
      const ms = clock(s, shown.current, performance.now())
      tick(ms)
      if (!ms) expire()
    }, 100)
    return () => clearInterval(id)
  }, [s, t.mode])

  function reset() {
    track([])
    lost(false)
    mark([])
    select('')
  }
  function simulate() {
    const next = trial(t.division, poset, history, selected)
    if (next) track(next)
    else lost(true)
    count(trials + 1)
    select('')
  }
  async function help() {
    if (!ready.hint || locked.current) return
    if (!hintStage) {
      setStage(1)
      setHint(
        best
          ? 'どの駒を取ると、相手が何を取っても勝てる形が残るでしょうか。'
          : fill
            ? '候補を切り替えて、相手のどの手にも応じられる形を探しましょう。'
            : '最後に安全な駒が1つだけ残った形から、逆に考えてみましょう。',
      )
      return
    }
    try {
      const { answers } = await ready.hint()
      setStage(2)
      if (best) setHint('勝ち手の例：' + pretty(q.game, answers[0]!))
      else if (q.format === 'all') setHint('正解：' + moves(q, answers))
      else if (numeric(q.format)) setHint('正解：' + answers.join('、'))
      else if (fill) setHint('正解の例：' + answers[0])
      else setHint('最善で進めると ' + term(answers[0] as 'P' | 'N'))
    } catch (e) {
      fail(e)
    }
  }
  const judge = q.format === 'judge'
  const hotkey = useEffectEvent((e: KeyboardEvent) => {
    if (testing || !judge || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    const key = e.key.toUpperCase()
    if (key === 'P' || key === 'N') {
      e.preventDefault()
      void finish(key)
    }
  })
  useEffect(() => {
    window.addEventListener('keydown', hotkey)
    return () => window.removeEventListener('keydown', hotkey)
  }, [])
  const candidate = best ? selected : choice
  return (
    <div
      className={'arena ' + (fill ? 'fill' : '') + (testing ? ' sandbox' : '')}
      onClickCapture={(e) => {
        // A second click can hit the next puzzle if the queue was already warm.
        const repeatedTouch =
          (e.nativeEvent as PointerEvent).pointerType === 'touch' &&
          s.entries.length > 0 &&
          performance.now() - shown.current < 150
        if (
          (e.detail > 1 || repeatedTouch) &&
          (e.target as HTMLElement).closest('.answers button,.piece,.question button')
        )
          e.stopPropagation()
      }}
    >
      <div className="scorebar">
        <strong>第 {s.entries.length + 1} 問</strong>
        <span>{s.score} 点</span>
        <span>{s.combo} コンボ</span>
        {t.mode !== 'Practice' && (
          <span>
            <Heart fill="currentColor" color="#c75637" size={17} />
            {s.lives || '∞'}
          </span>
        )}
        {t.mode === 'Rush' && (
          <span className={remaining < 10000 ? 'urgent' : ''}>
            <Timer size={17} />
            {Math.ceil(remaining / 1000)} 秒
          </span>
        )}
        <button className="link" onClick={() => finish(null, true)}>
          終了
        </button>
      </div>
      {previous ? (
        <div className={'last ' + previous.result} aria-live="polite">
          前の問題：
          {previous.result === 'skip' ? 'スキップ' : previous.result === 'correct' ? '正解' : '不正解'}　
          {previous.delta > 0 ? '+' : ''}
          {previous.delta} 点
        </div>
      ) : (
        <div className="last">
          {t.mode} ・ {term(t.division)}
        </div>
      )}
      <div className="round">
        <section className="panel field">
          <div className="tags">
            <strong>{term(q.game)}</strong> {levels[q.level - 1]} ・ {t.mode} ・ {term(t.division)}
          </div>
          <p>{q.rule} 最後の安全な駒を取れば勝ちです。</p>

          <Board
            key={index}
            board={variant.board}
            game={q.game}
            poset={poset}
            remaining={history.at(-1) ?? poset.all}
            selected={selected}
            marks={marks}
            chosen={!testing && q.format === 'all' ? selection(choice) : []}
            parameter={fill ? q : undefined}
            select={(id) => {
              if (!testing && q.format === 'all') {
                if (choice) change(changes + 1)
                choose(toggle(choice, id))
                return
              }
              if (best && t.instant && !testing) {
                void finish(id)
                return
              }
              if (selected && selected !== id) change(changes + 1)
              select(id === selected ? '' : id)
            }}
          />
          {t.division === 'Analysis' && (
            <div className="trial">
              {testing && (
                <>
                  {(poison || history.at(-1) === 0n) && (
                    <p>{poison ? '毒を取ったので負けです' : '最後の駒を取りました'}</p>
                  )}
                  <div className="actions">
                    <button disabled={!selected || poison} onClick={simulate}>
                      仮に取る
                    </button>
                    <button
                      disabled={!selected}
                      onClick={() =>
                        mark(
                          marks.includes(selected)
                            ? marks.filter((m) => m !== selected)
                            : [...marks, selected],
                        )
                      }
                    >
                      目印
                    </button>
                    <button
                      disabled={!history.length && !poison}
                      onClick={() => {
                        if (poison) lost(false)
                        else track(history.slice(0, -1))
                        select('')
                      }}
                    >
                      <Undo2 size={15} />
                      戻す
                    </button>
                    <button onClick={reset}>リセット</button>
                  </div>
                </>
              )}
              <button
                className="link"
                onClick={() => {
                  reset()
                  test(!testing)
                }}
              >
                {testing ? '元の盤面に戻って解答' : '仮想盤面で試す'}
              </button>
            </div>
          )}
        </section>
        <section className="panel question">
          <div className="eyebrow">{term(q.format)}</div>
          <h2>
            {testing
              ? '仮想盤面 ・ 解答停止中'
              : q.format === 'all'
                ? '勝ち手をすべて選ぼう'
                : numeric(q.format)
                  ? poset.poison
                    ? '安全部分のGrundy数'
                    : term(q.format)
                  : best
                    ? '勝てる手を1つ選ぼう'
                    : fill
                      ? '相手が必敗になる数は？'
                      : '今の手番は必勝？ 必敗？'}
          </h2>
          <p>
            {q.format === 'all'
              ? 'もう一度押すと選択を解除できます。'
              : numeric(q.format)
                ? '0以上の整数で解答。値の大小は強さを表しません。'
                : best
                  ? 'あなたが先手です。盤面で駒を選んでください。'
                  : fill
                    ? '相手が先手です。ほかの部分を固定したまま、候補を選んで盤面を完成させましょう。'
                    : 'お互いが最善の手を選ぶとき、今の手番の人はどうなりますか？'}
          </p>
          {fill && (
            <strong>
              {q.parameter}（表示中：{variant.value}）
            </strong>
          )}
          <ExpandedAnswer q={q} value={choice} set={choose} disabled={testing} />
          {(judge || fill) && (
            <div className="answers">
              {(fill ? q.variants.map((v) => v.value) : ['N', 'P']).map((v, i) => (
                <button
                  key={v}
                  disabled={testing}
                  aria-pressed={choice === v}
                  onClick={() => {
                    if (judge) {
                      void finish(v)
                      return
                    }
                    if (choice && choice !== v) change(changes + 1)
                    choose(v)
                    if (fill) {
                      reset()
                      setIndex(i)
                    }
                  }}
                >
                  {fill ? v : term(v as 'N' | 'P')}
                </button>
              ))}
            </div>
          )}
          {!judge && !(best && t.instant) && (
            <button
              className="primary"
              disabled={!valid(q, candidate) || testing}
              onClick={() => finish(candidate)}
            >
              {best && selected && !testing ? pretty(q.game, selected) + ' で解答' : '解答を確定'}
              <ArrowRight size={18} />
            </button>
          )}
          {best && t.instant && (
            <strong className="instant">{testing ? '仮想盤面' : '駒を選ぶと即時解答'}</strong>
          )}
          <div className="actions">
            {ready.hint && (
              <button className="link" onClick={help} disabled={hintStage === 2}>
                <Lightbulb size={16} />
                {hintStage ? '正解例を見る' : 'ヒント'}
              </button>
            )}
            <button className="link" onClick={() => finish(null)}>
              スキップ{t.mode !== 'Practice' && s.lives ? '（−1 ライフ）' : ''}
            </button>
          </div>
          {hint && <p role="status">{hint}</p>}
        </section>
      </div>
    </div>
  )
}
