import { useState } from 'react'
import { ArrowRight, Check, Clock, GraduationCap, Heart, RefreshCw, Download } from 'lucide-react'
import { presets, type RushSettings, defaults, formats, type Balance, type Setup } from '../puzzle/types'
import { supports, numeric } from '../puzzle/answers'
import { download } from '../puzzle/log'
import { Art, Banner } from './Art'
import { label, gameList, levels, modes } from './labels'

interface SettingsProps {
  setup: Setup
  change: (s: Setup) => void
}

function RushOptions({ setup: s, change }: SettingsProps) {
  const b = s.balance
  const settings: RushSettings = s.rush ?? {
    seconds: b.seconds,
    lives: b.lives,
    preset: b.seconds === 120 && b.lives === 3 ? 'Standard' : 'Custom',
    fixed: false,
  }
  const update = (rush: RushSettings) => change({ ...s, rush })
  const custom = settings.preset === 'Custom'
  return (
    <div className="rushOptions">
      <div className="choices">
        {(['Blitz', 'Standard', 'Marathon', 'Custom'] as const).map((preset, i) => (
          <button
            key={preset}
            aria-pressed={settings.preset === preset}
            onClick={() =>
              update(
                preset === 'Custom'
                  ? {
                      ...settings,
                      preset,
                      seconds: [60, 120, 300].includes(settings.seconds) ? settings.seconds : 120,
                      lives: [0, 1, 3, 5].includes(settings.lives) ? settings.lives : 3,
                    }
                  : { ...presets[preset], preset, fixed: false },
              )
            }
          >
            {preset}
            <small>{['60秒 / ∞', '120秒 / 3', '300秒 / 5', '自由設定'][i]}</small>
          </button>
        ))}
      </div>
      {custom && (
        <div className="actions">
          <select
            aria-label="Rush制限時間"
            value={settings.seconds}
            onChange={(e) => update({ ...settings, seconds: Number(e.target.value) })}
          >
            {[...new Set([60, 120, 300, settings.seconds])].map((t) => (
              <option key={t} value={t}>
                {t}秒
              </option>
            ))}
          </select>
          <select
            aria-label="Rushライフ"
            value={settings.lives}
            onChange={(e) => update({ ...settings, lives: Number(e.target.value) })}
          >
            {[...new Set([1, 3, 5, 0, settings.lives])].map((v) => (
              <option key={v} value={v}>
                ライフ {v || '無制限'}
              </option>
            ))}
          </select>
          <select
            aria-label="難易度進行"
            value={Number(settings.fixed)}
            onChange={(e) => update({ ...settings, fixed: e.target.value === '1' })}
          >
            <option value="0">段階上昇</option>
            <option value="1">固定</option>
          </select>
        </div>
      )}
      <p>
        {settings.seconds}秒 ・ ライフ {settings.lives || '無制限'} ・ Lv.{b.initial}{' '}
        {settings.fixed ? '固定' : 'から累計3問正解ごとに上昇'}
        {settings.preset === 'Marathon' ? '（上級者向け）' : ''}
      </p>
    </div>
  )
}
export function Lobby({ setup: s, change, play }: SettingsProps & { play: () => void }) {
  const [step, setStep] = useState(0)
  const [unsaved, setUnsaved] = useState(false)
  const blocked =
    !supports(s.game, s.format) ||
    (s.game === 'general' &&
      s.structure === 'Rooted' &&
      !s.rootPoison &&
      (s.format === 'completion' || (s.format === 'judge' && s.mode !== 'Practice')))
  const b = s.balance
  const term = (key: Parameters<typeof label>[0]) => label(key, s.terms)
  return (
    <>
      <section className="intro">
        <div>
          <div className="eyebrow">
            <i />
            PUZZLE LAB
          </div>
          <h1>パズルに挑戦</h1>
          <p>交互に駒を取り合うゲームで、勝負の行方を読み解こう。</p>
        </div>
        <Banner />
      </section>
      <div className="lobby">
        <section className="panel">
          <h2>
            <b>01</b>ゲームを選ぶ
          </h2>
          <div className="games">
            {gameList.map((g) => (
              <button
                key={g}
                aria-pressed={s.game === g}
                onClick={() =>
                  change({ ...s, game: g, format: supports(g, s.format) ? s.format : 'mixed' })
                }
              >
                {s.game === g && <Check size={18} />}
                <Art game={g} />
                {term(g)}
              </button>
            ))}
          </div>
          {s.game === 'general' && (
            <div className="structure">
              <div className="choices">
                {(['Random', 'Rooted', 'Mixed'] as const).map((structure) => (
                  <button
                    key={structure}
                    aria-pressed={structure === s.structure}
                    onClick={() => change({ ...s, structure })}
                  >
                    {structure}
                  </button>
                ))}
              </div>
              <p>
                Random は一般形、Rooted は全ての駒の下に最小元 R があります。Mixed は両者を混ぜます。
              </p>
              {s.structure !== 'Random' && (
                <label>
                  <input
                    type="checkbox"
                    checked={s.rootPoison}
                    onChange={(e) => change({ ...s, rootPoison: e.target.checked })}
                  />
                  Rooted の最小元 R を毒にする
                </label>
              )}
              {s.structure !== 'Random' && !s.rootPoison && (
                <p>毒なし Rooted は常に必勝。競技の勝敗予想と穴埋めから除きます。</p>
              )}
            </div>
          )}
          {s.game === 'divisor' && s.format !== 'completion' && (
            <div className="structure">
              <strong>出題局面</strong>
              <div className="choices">
                {(['initial', 'middle', 'mixed'] as const).map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={v === s.divisorStage}
                    onClick={() => change({ ...s, divisorStage: v })}
                  >
                    {['初期局面', '途中局面', 'Mixed'][i]}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="tutorial">
            <button className="link" onClick={() => setStep(step ? 0 : 1)}>
              <GraduationCap size={19} /> はじめての方へ ・ 遊び方 {step ? '−' : '＋'}
            </button>
            {step === 1 && (
              <p>
                2人で交互に駒を取り、最後の駒を取れば勝ちです。毒を取ると即負けです。
                <br />
                練習：残り1個。あなたの番です。
                <button onClick={() => setStep(2)}>最後の1個を取る</button>
              </p>
            )}
            {step === 2 && (
              <p>
                あなたの勝ち！
                相手に手が残りません。お互いが最善の手を選ぶとき、今の手番の人が勝てるなら「必勝」、負けるなら「必敗」です。
                <br />
                盤面をタップして消える範囲を確認し、解答を確定しましょう。穴埋めでは相手が先に動きます。
              </p>
            )}
          </div>
        </section>
        <section className="panel setup">
          <h2>
            <b>02</b>プレイ設定
          </h2>
          <div className="row">
            <strong>モード</strong>
            <div className="choices">
              {modes.map((m, i) => {
                const Icon = [GraduationCap, Clock, Heart][i]!
                return (
                  <button
                    key={m}
                    aria-pressed={s.mode === m}
                    onClick={() =>
                      change({
                        ...s,
                        mode: m,
                        format: m !== 'Practice' && s.format === 'completion' ? 'mixed' : s.format,
                      })
                    }
                  >
                    <Icon size={16} />
                    {m}
                  </button>
                )
              })}
            </div>
          </div>
          {s.mode === 'Rush' ? (
            <RushOptions setup={s} change={change} />
          ) : (
            <p className="description">
              {s.mode === 'Practice'
                ? '時間・ライフ無制限。ヒントを使って練習できます。'
                : 'ライフ' + b.lives + '個で挑戦。' + b.interval + '問正解ごとに難しくなります。'}
            </p>
          )}
          <div className="row">
            <strong>問題</strong>
            <div className="choices">
              {(['mixed', ...formats] as const).map((f) => (
                <button
                  key={f}
                  disabled={!supports(s.game, f) || (s.mode !== 'Practice' && f === 'completion')}
                  aria-pressed={s.format === f}
                  onClick={() => change({ ...s, format: f })}
                >
                  {term(f)}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            {s.format === 'all' && (
              <div className="choices">
                {['P/N 混合', 'N局面限定'].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={!!s.onlyN === !!i}
                    onClick={() => change({ ...s, onlyN: !!i })}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
            {s.format !== 'mixed' && numeric(s.format) && (
              <p>毒があるときは安全部分のGrundy数を答えます。数値の大小は強さを表しません。</p>
            )}
          </div>
          <div className="row">
            <strong>部門</strong>
            <div className="choices">
              {(['Mental', 'Analysis'] as const).map((d) => (
                <button
                  key={d}
                  aria-pressed={s.division === d}
                  onClick={() => change({ ...s, division: d })}
                >
                  {term(d)}
                </button>
              ))}
            </div>
          </div>
          <p className="description">
            {s.division === 'Mental'
              ? '駒が消える範囲だけを確認できます。'
              : '仮に駒を取ったり、目印を付けたりできます。'}
          </p>
          <div className="row">
            <strong>難易度</strong>
            <div className="choices">
              {levels.map((l, i) => (
                <button
                  key={l}
                  aria-pressed={b.initial === i + 1}
                  onClick={() => change({ ...s, balance: { ...b, initial: i + 1 } })}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="row">
            <strong>勝ち手</strong>
            <div className="choices">
              {['選択して確定', '即時解答'].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={!!s.instant === !!i}
                  onClick={() => {
                    change({ ...s, instant: !!i })
                    try {
                      localStorage.setItem('playground.instant', String(!!i))
                      setUnsaved(false)
                    } catch {
                      setUnsaved(true)
                    }
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <p className="description">勝敗予想は即答（N / P キー対応）。穴埋めは練習専用です。</p>
          {unsaved && <p role="alert">解答方式を端末に保存できません。</p>}
          {blocked && <p role="alert">この条件では出題できません。毒ありか勝ち手を選択してください。</p>}
          <button className="primary" onClick={play} disabled={blocked}>
            スタート <ArrowRight size={21} />
          </button>
        </section>
      </div>
    </>
  )
}

const fields: [Exclude<keyof Balance, 'weights'>, string, number, number][] = [
  ['seconds', 'Rush 秒数', 1, 1800],
  ['lives', 'ライフ', 1, 99],
  ['base', '基本点', 1, 10000],
  ['penalty', '誤答減点 × 難度', 0, 10000],
  ['bonus', 'コンボ増分 %', 0, 100],
  ['cap', 'コンボ上限', 0, 100],
  ['interval', '難度上昇間隔', 1, 100],
  ['initial', '初期難度', 1, 5],
]
export function Tuner({ setup: s, change, back }: SettingsProps & { back: () => void }) {
  const [draft, set] = useState(s)
  const b = draft.balance
  return (
    <form
      className="panel tune"
      onSubmit={(e) => {
        e.preventDefault()
        const next = { ...draft }
        if (b.lives !== s.balance.lives || b.seconds !== s.balance.seconds) delete next.rush
        change(next)
        back()
      }}
    >
      <h2>Balance Tuner</h2>
      <p>試遊用の暫定値です。設定は次のスタートから適用され、試遊記録に残ります。</p>
      <div className="inputs">
        {fields.map(([k, title, min, max]) => (
          <label key={k}>
            {title}
            <input
              type="number"
              min={min}
              max={max}
              required
              value={Number.isNaN(b[k]) ? '' : b[k]}
              onChange={(e) => set({ ...draft, balance: { ...b, [k]: e.target.valueAsNumber } })}
            />
          </label>
        ))}
        <label>
          問題形式
          <select
            value={draft.format}
            onChange={(e) => set({ ...draft, format: e.target.value as Setup['format'] })}
          >
            {(['mixed', ...formats] as const).map((f) => (
              <option
                key={f}
                value={f}
                disabled={!supports(draft.game, f) || (draft.mode !== 'Practice' && f === 'completion')}
              >
                {label(f, s.terms)}
              </option>
            ))}
          </select>
        </label>
        <label>
          試遊者ID（任意・匿名）
          <input
            maxLength={32}
            value={draft.player}
            onChange={(e) => set({ ...draft, player: e.target.value })}
          />
        </label>
        <label>
          経験レベル
          <select
            value={draft.experience}
            onChange={(e) => set({ ...draft, experience: e.target.value })}
          >
            {['未回答', '初めて', '少し経験', '経験者'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <h3>難度モデルの重み</h3>
      <p>試遊前の暫定モデルです。比率で指定します。候補の中から目標難度に近い問題を優先します。</p>
      {(['Mental', 'Analysis'] as const).map((d) => (
        <fieldset key={d}>
          <legend>{d}</legend>
          <div className="inputs">
            {['駒数', '選択肢', '構造', '解の希少性', '推論の複雑さ', '必要知識'].map((t, i) => (
              <label key={i}>
                {t}
                <input
                  required
                  type="number"
                  min={0}
                  max={100}
                  value={Number.isNaN(b.weights[d][i]) ? '' : b.weights[d][i]}
                  onChange={(e) =>
                    set({
                      ...draft,
                      balance: {
                        ...b,
                        weights: {
                          ...b.weights,
                          [d]: b.weights[d].map((v, j) => (j === i ? e.target.valueAsNumber : v)),
                        },
                      },
                    })
                  }
                />
              </label>
            ))}
            {!b.weights[d].some(Boolean) && <p role="alert">重みを1つ以上指定してください。</p>}
          </div>
        </fieldset>
      ))}
      <div className="actions">
        <button
          type="button"
          onClick={() => {
            const next = { ...draft, balance: defaults, format: 'mixed' as const }
            delete next.rush
            set(next)
          }}
        >
          <RefreshCw size={16} />
          初期値
        </button>
        <button
          type="button"
          onClick={(e) => {
            if (e.currentTarget.form!.reportValidity()) download('tuner.json', draft)
          }}
        >
          <Download size={16} />
          JSON
        </button>
        <button disabled={Object.values(b.weights).some((w) => !w.some(Boolean))} className="primary">
          適用して戻る
        </button>
      </div>
    </form>
  )
}
