import { useRef, useState } from 'react'
import type { Poset } from '../core/poset'
import type { Board as Shape, Game } from '../puzzle/types'
import {
  current,
  note,
  write,
  mark,
  go,
  extend,
  undo,
  redo,
  bookmark,
  prune,
  type Tree,
  type Note,
} from '../puzzle/manual'
import { Board, pretty } from './Board'

export function Workspace({
  board,
  game,
  p,
  tree: t,
  set,
  leave,
  onMove,
  removed,
}: {
  board: Shape
  game: Game
  p: Poset
  tree: Tree
  set: (next: Tree) => void
  leave: () => void
  onMove?: () => void
  removed?: import('./Board').RemovedDisplay
}) {
  const [selected, select] = useState('')
  const [error, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const n = current(t),
    memo = note(t)
  const same = t.nodes.filter((x) => x.mask === n.mask && x.id !== n.id)
  function jump(tree: Tree) {
    set(tree)
    select('')
    warn('')
  }
  function play() {
    try {
      const next = extend(t, p, selected)
      if (next) jump(next)
      else warn('毒を取ったので負けです')
      onMove?.()
    } catch (err) {
      warn(String(err))
    }
  }
  const choose = (id: string) => {
    warn('')
    select(selected === id ? '' : id)
  }
  const children = new Map<number, typeof t.nodes>()
  for (const node of t.nodes)
    if (node.parent !== null) {
      if (!children.has(node.parent)) children.set(node.parent, [])
      children.get(node.parent)!.push(node)
    }
  function branch(node: typeof n, depth: number): React.ReactNode {
    return (
      <div key={node.id}>
        <button
          style={{ marginLeft: Math.min(depth, 8) * 12 }}
          aria-pressed={node.id === t.cursor}
          onClick={() => jump(go(t, node.id))}
        >
          {node.star ? '★ ' : ''}#{node.id}　
          {node.parent === null ? '初期局面' : '↳ ' + pretty(game, node.move)}
        </button>
        {children.get(node.id)?.map((x) => branch(x, depth + 1))}
      </div>
    )
  }
  return (
    <>
      <Board
        board={board}
        game={game}
        poset={p}
        removed={removed}
        remaining={BigInt(n.mask)}
        selected={selected}
        marks={Object.keys(memo.marks)}
        symbols={memo.marks}
        select={choose}
      />
      <div className="trial">
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <div className="memoLine">
            仮想 #{n.id}　{same.length > 0 ? '同一局面 #' + same[0]!.id + '　' : ''}自分の記録　
            {memo.pn || '未判定'} {memo.sg && 'SG ' + memo.sg} {memo.text}
          </div>
        )}
        <div className="actions">
          <button disabled={!selected} onClick={play}>
            仮に取る
          </button>
          <button
            disabled={!selected}
            onClick={() => set(mark(t, selected, memo.marks[selected] ? null : '目印'))}
          >
            目印
          </button>
          <button disabled={!t.cursor && !error} onClick={() => jump(error ? t : undo(t))}>
            戻す
          </button>
          <button onClick={() => jump(go(t, 0))}>リセット</button>
          <button onClick={() => dialog.current?.showModal()}>探索木</button>
        </div>
        <button className="link" onClick={leave}>
          元の盤面に戻って解答
        </button>
      </div>
      <dialog className="manual" ref={dialog}>
        <div className="dialogTop">
          <strong>探索木 ・ 仮想 #{n.id}</strong>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </div>
        <p>自分の記録のみ。印や値の正誤は判定しません。</p>
        <div className="actions">
          <button disabled={!t.cursor} onClick={() => jump(undo(t))}>
            一手戻す
          </button>
          <button disabled={!t.redo.length} onClick={() => jump(redo(t))}>
            やり直す
          </button>
          <button onClick={() => set(bookmark(t))} aria-pressed={n.star}>
            ★ ブックマーク
          </button>
        </div>
        <div className="actions">
          {(['候補', '除外', '目印', null] as const).map((m) => (
            <button
              key={m ?? 'clear'}
              disabled={!selected}
              aria-pressed={!!m && memo.marks[selected] === m}
              onClick={() => set(mark(t, selected, m))}
            >
              {m === '目印' ? '★ その他' : (m ?? '印を解除')}
            </button>
          ))}
        </div>
        <small>
          {selected ? pretty(game, selected) + ' の印' : '印を付ける駒を仮想盤面で選択してください'}
        </small>
        <div className="actions">
          <label>
            自分の判定{' '}
            <select
              value={memo.pn}
              onChange={(e) => set(write(t, { pn: e.target.value as Note['pn'] }))}
            >
              <option value="">未判定</option>
              <option>P</option>
              <option>N</option>
            </select>
          </label>
          <label>
            自分のSG{' '}
            <input
              inputMode="numeric"
              maxLength={4}
              value={memo.sg}
              onChange={(e) => {
                if (/^\d*$/.test(e.target.value)) set(write(t, { sg: e.target.value }))
              }}
            />
          </label>
        </div>
        <label>
          自由メモ
          <textarea
            rows={2}
            maxLength={2000}
            value={memo.text}
            onChange={(e) => set(write(t, { text: e.target.value }))}
          />
        </label>
        <div className="actions">
          {t.nodes
            .filter((x) => x.star)
            .map((x) => (
              <button key={x.id} onClick={() => jump(go(t, x.id))}>
                ★ #{x.id}
              </button>
            ))}
        </div>
        <div className="branches">{branch(t.nodes[0]!, 0)}</div>
        <button
          disabled={!t.cursor}
          onClick={() => {
            if (confirm('この局面と下の分岐をすべて削除しますか？')) jump(prune(t, n.id))
          }}
        >
          この分岐を削除
        </button>
      </dialog>
    </>
  )
}
