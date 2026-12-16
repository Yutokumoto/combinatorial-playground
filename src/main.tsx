import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Poset } from './core/poset'
import { analyze } from './analysis/solver'
import './style.css'

// A fixed, bounded browser smoke test. Never run arbitrary searches on the UI thread.
const example = new Poset({
  nodes: ['A', 'B', 'C', 'D'],
  relations: [
    ['A', 'B'],
    ['B', 'C'],
  ],
  poison: ['A'],
})

function CoreCheck() {
  const [result, setResult] = useState<ReturnType<typeof analyze>>()
  return (
    <main>
      <small>COMBINATORIAL PLAYGROUND　/　V0.1</small>
      <h1>数学コアの動作確認</h1>
      <p>
        選んだ駒と、その上につながる駒が消えます。
        <br />
        毒の駒 A を取ると、その場で負けです。
      </p>
      <svg
        viewBox="0 0 320 200"
        role="img"
        aria-label="A、B、C の順に上へ連なる山と、独立した D。A は毒"
      >
        <path d="M110 36V164" stroke="#967453" strokeWidth="4" />
        {example.nodes.map((id, i) => (
          <g
            key={id}
            transform={i === 3 ? 'translate(210 164)' : 'translate(110 ' + (164 - 64 * i) + ')'}
          >
            <circle r="23" fill={i ? '#86512d' : '#a72e21'} />
            <text textAnchor="middle" dy=".35em" fill="white">
              {id}
            </text>
          </g>
        ))}
        <text x="44" y="170" fill="#a72e21">
          毒
        </text>
      </svg>
      <button onClick={() => setResult(result ? undefined : analyze(example))}>
        {result ? '解析を閉じる' : 'この例を解析する'}
      </button>
      <div aria-live="polite">
        {result &&
          (result.status === 'complete' ? (
            <p>
              {result.pn === 'N' ? '必勝（N）' : '必敗（P）'} · Grundy数 {result.sg} · 勝ち手{' '}
              {result.wins.join('、')}
            </p>
          ) : (
            '未判定'
          ))}
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<CoreCheck />)
