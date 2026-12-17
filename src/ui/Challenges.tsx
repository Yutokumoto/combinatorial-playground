import { useState, useRef, useEffect, useLayoutEffect } from 'react'
import { Poset } from '../core/poset'
import { catalog, type Challenge } from '../puzzle/catalog'
import { type Division, type Terms, games } from '../puzzle/types'
import {
  fresh,
  loadProgress,
  saveProgress,
  progressKey,
  PlayTime,
  attempted,
  type Progress,
} from '../puzzle/progress'
import { selection, toggle, valid } from '../puzzle/answers'
import { createTree } from '../puzzle/manual'
import { label } from './labels'
import { Board, pretty, Thumbnail } from './Board'
import { Review } from './Review'
import { Workspace } from './Workspace'
import { ExpandedAnswer } from './Answer'

const time = (ms: number) => Math.floor(ms / 60000) + '分' + Math.floor((ms / 1000) % 60) + '秒'
const title = (q: Challenge) => q.title + ' ・ ' + label(q.format, '一般')

export function Challenges({ division, terms }: { division: Division; terms: Terms }) {
  const [d, choose] = useState(division)
  const [game, setGame] = useState('')
  const [level, setLevel] = useState('')
  const [theme, setTheme] = useState('')
  const [active, play] = useState<{ q: Challenge; s: Progress }>()
  const [error, warn] = useState('')
  const [refresh, reload] = useState(0)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [active])
  if (active) return <Attempt q={active.q} initial={active.s} leave={() => play(undefined)} />
  const shown = catalog.filter(
    (q) =>
      (!game || game === q.game) &&
      (!level || String(q.level) === level) &&
      (!theme || theme === q.theme),
  )
  function card(q: Challenge) {
    let s: Progress | null = null
    try {
      s = loadProgress(q, d)
    } catch {
      return (
        <div key={q.id} role="alert">
          {title(q)} の記録を読めません。
          <button
            onClick={() => {
              if (confirm('この問題・部門の記録のみ初期化しますか？'))
                try {
                  localStorage.removeItem(progressKey(q, d))
                  reload(refresh + 1)
                } catch {
                  warn('端末の保存領域を利用できません')
                }
            }}
          >
            記録を初期化
          </button>
        </div>
      )
    }
    return (
      <article key={q.id} className="panel task" data-id={q.id}>
        <div className="tags">
          {label(q.game, terms)} ・ Lv.{q.level} ・ {q.theme}
        </div>
        <h3>{title(q)}</h3>
        <Thumbnail board={q.variants[0]!.board} game={q.game} />
        {q.related && <small>{q.related} からの途中局面</small>}
        <p>{q.reason}</p>
        <small>
          {s?.status ?? '未挑戦'} {s && ' ・ ' + time(s.elapsed) + ' ・ ' + s.attempts.length + '回'}
        </small>
        <button
          className="primary"
          aria-label={title(q) + ' に挑戦'}
          onClick={() => play({ q, s: s ?? fresh(q, d) })}
        >
          {!s ? '挑戦する' : s.status === '挑戦中' ? '続きから' : '再挑戦'}
        </button>
        {s && s.attempts.length > 0 && (
          <details>
            <summary>試行履歴</summary>
            {s.attempts.map((a, i) => (
              <p key={i}>
                {time(a.elapsed)} ・ {a.answer === null ? '解答開示' : a.correct ? '正解' : '不正解'}
              </p>
            ))}
          </details>
        )}
      </article>
    )
  }
  return (
    <section className="shelf">
      <div className="eyebrow">CHALLENGE / 固定問題集</div>
      <h1>時間をかけて、読み解く</h1>
      <p>
        制限時間・ライフ・得点なし。部門ごとに端末に自動保存します。難度は暫定で、人による評価前です。
      </p>
      <div className="actions">
        {(['Mental', 'Analysis'] as const).map((x) => (
          <button key={x} aria-pressed={x === d} onClick={() => choose(x)}>
            {label(x, terms)}
          </button>
        ))}
      </div>
      <p>
        {d === 'Mental' ? '外部補助なしで挑戦しましょう。' : '手書きと手動探索を使えます。'}
        外部の自動解答は禁止です。利用の監視は行いません。
      </p>
      <div className="actions">
        <select aria-label="ゲームで絞る" value={game} onChange={(e) => setGame(e.target.value)}>
          <option value="">全ゲーム</option>
          {games.map((g) => (
            <option key={g} value={g}>
              {label(g, terms)}
            </option>
          ))}
        </select>
        <select aria-label="難度で絞る" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">全難度</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              Lv.{n}
            </option>
          ))}
        </select>
        <select aria-label="テーマで絞る" value={theme} onChange={(e) => setTheme(e.target.value)}>
          <option value="">全テーマ</option>
          {[...new Set(catalog.map((q) => q.theme))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      {!shown.length && <p>該当する問題はありません。</p>}
      {[true, false].map(
        (rect) =>
          shown.some((q) => !!q.rectangle === rect) && (
            <section key={String(rect)}>
              <h2>{rect ? '長方形の攻略 ・ 転置は共通' : '途中局面と他のゲーム'}</h2>
              <div className="taskGrid">{shown.filter((q) => !!q.rectangle === rect).map(card)}</div>
            </section>
          ),
      )}
    </section>
  )
}
function Attempt({ q, initial, leave }: { q: Challenge; initial: Progress; leave: () => void }) {
  const board = q.variants[0]!.board
  const [p] = useState(() => new Poset(board))
  const [clock] = useState(() => new PlayTime(initial.elapsed))
  const [s, set] = useState(initial)
  const live = useRef(initial)
  const worker = useRef<Worker | undefined>(undefined)
  const [phase, phaseTo] = useState<'loading' | 'playing' | 'done' | 'error'>('loading')
  const [elapsed, tick] = useState(initial.elapsed)
  const [notice, notify] = useState('')
  const [unsaved, warn] = useState(false)
  const [confirming, ask] = useState(false)
  const [busy, wait] = useState(false)
  const submitted = useRef<string | null>(null)
  const removed = useState(false)
  const [preview, select] = useState('')
  function save(next: Progress) {
    const now = { ...next, elapsed: clock.read(performance.now()) }
    live.current = now
    try {
      saveProgress(q, now)
      warn(false)
    } catch {
      warn(true)
    }
    return now
  }
  function change(patch: Partial<Progress>) {
    set(save({ ...live.current, ...patch }))
  }
  function finish(value: string | null, correct: boolean) {
    if (correct || value === null) clock.pause(performance.now())
    const next = attempted({ ...live.current, elapsed: clock.read(performance.now()) }, value, correct)
    if (correct || value === null) {
      set(save({ ...next, answer: '', virtual: false }))
      phaseTo('done')
    } else {
      set(save(next))
      notify('不正解 ・ もう一度考えてみよう')
    }
  }
  useEffect(() => {
    if (phase === 'done' || phase === 'error') return
    if (phase === 'playing') {
      function suspend() {
        clock.pause(performance.now())
        save(live.current)
      }
      function resume() {
        if (!document.hidden) clock.resume(performance.now())
      }
      function visibility() {
        if (document.hidden) suspend()
        else resume()
      }
      resume()
      save(live.current)
      const timer = setInterval(() => {
        if (!document.hidden) tick(save(live.current).elapsed)
      }, 1000)
      document.addEventListener('visibilitychange', visibility)
      window.addEventListener('pagehide', suspend)
      window.addEventListener('pageshow', resume)
      return () => {
        clearInterval(timer)
        document.removeEventListener('visibilitychange', visibility)
        window.removeEventListener('pagehide', suspend)
        window.removeEventListener('pageshow', resume)
        suspend()
      }
    }
  }, [phase])
  useEffect(() => {
    const w = new Worker(new URL('../puzzle/challenge.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    const fail = () => {
      w.terminate()
      phaseTo('error')
    }
    const timer = setTimeout(fail, 5000)
    w.onerror = fail
    w.onmessage = ({ data }) => {
      clearTimeout(timer)
      if (data.ready) phaseTo('playing')
      else if (typeof data.correct === 'boolean' && submitted.current !== null) {
        finish(submitted.current, data.correct)
        submitted.current = null
        wait(false)
      } else fail()
    }
    w.postMessage({ id: q.id, version: q.version })
    return () => {
      w.terminate()
      clearTimeout(timer)
    }
  }, [q])
  function submit() {
    if (submitted.current !== null || s.virtual || !valid(q, s.answer)) return
    submitted.current = s.answer
    wait(true)
    worker.current?.postMessage({ answer: s.answer })
  }
  const error = unsaved && <p role="alert">端末に保存できません。空き容量を確認してください。</p>
  if (phase === 'loading' || phase === 'error')
    return (
      <div className="panel">
        <p>{phase === 'loading' ? '問題を検証しています…' : '未判定のため出題を停止しました。'}</p>
        <button onClick={leave}>一覧へ戻る</button>
      </div>
    )
  if (phase === 'done') {
    const last = s.attempts.at(-1)!
    return (
      <>
        <section className="panel">
          <h2>
            {last.correct ? '正解！' : '解答の確認'} ・ {s.status}
          </h2>
          {error}
          <p>
            {title(q)}　累計 {time(s.elapsed)}
          </p>
          <p>
            毒を取る手は即負けです。安全な手の行き先で値が0のものが勝ち手です。表の遷移先の値に現れない最小の非負整数が現在のGrundy数です。
          </p>
        </section>
        <Review
          back={leave}
          entry={{
            question: q,
            answer: last.answer,
            result: last.correct ? 'correct' : 'skip',
            elapsed: s.elapsed,
            changes: 0,
            wait: 0,
            trials: 0,
            hints: 0,
            delta: 0,
          }}
        />
      </>
    )
  }
  const analysis = s.division === 'Analysis'
  const virtual = analysis && s.virtual
  const best = q.format === 'best'
  function answer(value: string) {
    if (!busy && !virtual) {
      notify('')
      change({ answer: value })
    }
  }
  return (
    <div className={'arena challenge' + (virtual ? ' sandbox' : '')}>
      <div className="scorebar">
        <strong>Challenge</strong>
        <span>{time(elapsed)}</span>
        <span>{s.division}</span>
        <button className="link" disabled={busy} onClick={leave}>
          中断
        </button>
      </div>
      <div className="last" aria-live="polite">
        {error || notice || title(q)}
      </div>
      <div className="round">
        <section className="panel field">
          <div className="tags">
            Lv.{q.level} ・ {q.theme} ・ {s.status}
          </div>
          <p>{q.rule}</p>
          {virtual && s.workspace ? (
            <Workspace
              board={board}
              game={q.game}
              p={p}
              tree={s.workspace}
              set={(workspace) => change({ workspace })}
              leave={() => change({ virtual: false })}
              removed={removed}
            />
          ) : (
            <>
              <Board
                board={board}
                game={q.game}
                poset={p}
                remaining={p.all}
                marks={[]}
                removed={removed}
                selected={best ? s.answer : preview}
                chosen={q.format === 'all' ? selection(s.answer) : []}
                select={(id) => {
                  if (best) answer(id === s.answer ? '' : id)
                  else if (q.format === 'all') answer(toggle(s.answer, id))
                  else select(id)
                }}
              />
              {analysis && (
                <div className="trial">
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => {
                      ask(false)
                      change({ virtual: true, workspace: s.workspace ?? createTree(p) })
                    }}
                  >
                    仮想盤面で試す
                  </button>
                </div>
              )}
            </>
          )}
        </section>
        <section className="panel question">
          <div className="eyebrow">CHALLENGE ・ {q.id}</div>
          <h2>
            {virtual
              ? '仮想盤面 ・ 解答停止中'
              : best
                ? '勝てる手を1つ選ぼう'
                : q.format === 'all'
                  ? '勝ち手をすべて選ぼう'
                  : label(q.format, '一般')}
          </h2>
          {confirming ? (
            <>
              <strong>解答を開くと自力クリアにはなりません。</strong>
              <div className="actions">
                <button onClick={() => ask(false)}>考え続ける</button>
                <button onClick={() => finish(null, false)}>開示を確定</button>
              </div>
            </>
          ) : (
            <>
              {q.format === 'judge' && (
                <div className="answers">
                  {(['N', 'P'] as const).map((v) => (
                    <button
                      key={v}
                      disabled={virtual || busy}
                      aria-pressed={s.answer === v}
                      onClick={() => answer(v)}
                    >
                      {label(v, '併記')}
                    </button>
                  ))}
                </div>
              )}
              <ExpandedAnswer q={q} value={s.answer} set={answer} disabled={virtual || busy} />
              <button
                className="primary"
                disabled={busy || virtual || !valid(q, s.answer)}
                onClick={submit}
              >
                {best && s.answer ? pretty(q.game, s.answer) + ' で解答' : '解答を確定'}
              </button>
              <div className="actions">
                <button className="link" disabled={virtual || busy} onClick={() => ask(true)}>
                  解答を見る
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
