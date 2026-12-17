import { useState, useLayoutEffect, useRef } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { divisors } from '../puzzle/boards'
import { Poset } from '../core/poset'
import type { Board as Shape, Game, Question } from '../puzzle/types'

function layout(board: Shape, game: Game, poset: Poset) {
  const points = new Map<string, { x: number; y: number }>()
  let width = 0,
    height = 0
  if (game === 'chomp' || game === 'divisor') {
    board.nodes.forEach((id, i) => {
      const [y, x] = game === 'chomp' ? id.split(',').map(Number) : [1 + Math.floor(i / 5), 1 + (i % 5)]
      const step = game === 'chomp' ? 46 : 54
      points.set(id, { x: x! * step - step / 2, y: y! * step - step / 2 })
      width = Math.max(width, x! * step)
      height = Math.max(height, y! * step)
    })
  } else {
    // Rank by longest descending path. Keep the same positions after a trial.
    const ranks = new Map<string, number>()
    function rank(id: string): number {
      const cached = ranks.get(id)
      if (cached !== undefined) return cached
      const row = Math.max(0, ...poset.covers.filter(([, y]) => y === id).map(([x]) => rank(x) + 1))
      ranks.set(id, row)
      return row
    }
    const step = game === 'nim' ? 42 : 64
    height = (1 + Math.max(...board.nodes.map(rank))) * step
    const piles = board.piles ?? [board.nodes]
    piles.forEach((pile) => {
      const rows = Array.from({ length: height / step }, (_, i) => pile.filter((id) => rank(id) === i))
      const w = Math.max(1, ...rows.map((row) => row.length)) * 60
      rows.forEach((row, i) =>
        row.forEach((id, j) =>
          points.set(id, {
            x: width + w / 2 + (j - (row.length - 1) / 2) * 60,
            y: height - step * (i + 0.5),
          }),
        ),
      )
      width += w + 18
    })
    width -= 18
  }
  return { points, width, height }
}

// Route long covers through the gaps between ranks so an unrelated piece
// cannot hide a link or appear to lie on it.
type Point = { x: number; y: number }
function path(from: Point, to: Point, points: Map<string, Point>) {
  const steps = (from.y - to.y) / 64
  let d = 'M' + from.x + ' ' + from.y
  if (steps > 1) {
    d += ' V' + (from.y - 28)
    for (let i = 1; i < steps; i++) {
      const y = from.y - i * 64
      let x = from.x + ((to.x - from.x) * i) / steps
      const obstacle = [...points.values()].find((p) => p.y === y && Math.abs(x - p.x) < 27)
      if (obstacle) x = obstacle.x + (x < obstacle.x ? -27 : 27)
      d += ' L' + x + ' ' + (y + 28) + ' V' + (y - 28)
    }
    d += ' L' + to.x + ' ' + (to.y + 28)
  }
  return d + ' L' + to.x + ' ' + to.y
}

export function pretty(game: Game, id: string) {
  if (game === 'multi' || game === 'nim') {
    const [heap, node] = id.split(':')
    return '山' + (Number(heap) + 1) + '・' + node
  }
  if (game === 'chomp') return id.replace(',', '行') + '列'
  return id
}

function highlights(q: Question, id: string, board: Shape) {
  if (q.game === 'chomp') return id.startsWith(q.parameter.match(/\d+/)?.[0] + ',')
  if (q.game === 'general') return /^\d+$/.test(id) || q.parameter.startsWith(id + ' ')
  if (q.game === 'divisor') return id === board.nodes.at(-1) || !q.variants[0]!.board.nodes.includes(id)
  return board.piles?.at(-1)?.includes(id)
}

export function Thumbnail({ board, game }: { board: Shape; game: Game }) {
  const p = new Poset(board)
  const { points, width, height } = layout(board, game, p)
  return (
    <svg aria-label="出題盤面" className="thumb" viewBox={'0 0 ' + width + ' ' + height}>
      {game !== 'chomp' &&
        game !== 'divisor' &&
        p.covers.map(([a, b]) => (
          <path
            key={a + '-' + b}
            d={path(points.get(a)!, points.get(b)!, points)}
            fill="none"
            stroke="#92704e"
            strokeWidth={4}
          />
        ))}
      {board.nodes.map((id) => {
        const { x, y } = points.get(id)!
        return (
          <rect
            key={id}
            x={x - 19}
            y={y - 19}
            width={38}
            height={38}
            rx={game === 'chomp' ? 5 : 19}
            fill={p.bit(id) & p.poison ? '#ae3728' : game === 'nim' ? '#177666' : '#985731'}
          />
        )
      })}
    </svg>
  )
}

export type RemovedDisplay = [boolean, (visible: boolean) => void]
interface Props {
  removed?: RemovedDisplay | undefined
  parameter?: Question | undefined
  winners?: string[]
  mine?: string | null
  chosen?: string[]
  symbols?: Record<string, string>

  board: Shape
  game: Game
  poset: Poset
  remaining: bigint
  selected: string
  marks: string[]
  select: (id: string) => void
}

export function Board({
  board,
  game,
  poset,
  remaining,
  selected,
  marks,
  select,
  parameter,
  winners,
  mine,
  chosen = [],
  symbols = {},
  removed,
}: Props) {
  const [magnify, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; mouse: boolean } | null>(null)
  const moved = useRef(false)
  const [fit, setFit] = useState(1)
  const [hover, setHover] = useState('')
  const fallback = useState(false)
  const [ghosts, showGhosts] = removed ?? fallback
  const ids = game === 'divisor' && board.dividend ? divisors(board.dividend) : board.nodes
  const { points, width, height } = layout(ghosts ? { ...board, nodes: ids } : board, game, poset)
  useLayoutEffect(() => {
    const box = viewport.current!
    const observer = new ResizeObserver(() => {
      setFit(
        Math.max(
          0.65,
          Math.min(1.32, (box.clientWidth - 12) / (width + 12), (box.clientHeight - 12) / (height + 28)),
        ),
      )
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [width, height])
  const zoom = Math.min(2.5, fit * magnify)
  const focus = hover && poset.bit(hover) & remaining ? hover : selected
  const preview = focus && points.has(focus) ? poset.up(poset.bit(focus)) & remaining : 0n
  const visible = (id: string) => !!(poset.bit(id) & remaining)
  return (
    <div className="boardArea">
      {game === 'divisor' && board.dividend && (
        <div className="divisorTitle">
          <strong>
            {board.dividend}の約数ゲーム — {ids.length === board.nodes.length ? '初期局面' : '途中局面'}
          </strong>
          <span>
            残り{poset.ids(remaining).length}個 / 全{ids.length}個
          </span>
          <button aria-pressed={ghosts} onClick={() => showGhosts(!ghosts)}>
            除去済み{ghosts ? 'を隠す' : 'を表示'}
          </button>
        </div>
      )}
      <div className="zoom">
        <button aria-label="縮小" disabled={magnify <= 0.75} onClick={() => setZoom(magnify - 0.25)}>
          <ZoomOut size={16} />
        </button>
        <button aria-label="拡大" disabled={zoom >= 2.5} onClick={() => setZoom(magnify + 0.5)}>
          <ZoomIn size={16} />
        </button>
      </div>
      <div
        className="scroll"
        ref={viewport}
        onPointerDown={(e) => {
          const box = e.currentTarget
          moved.current = false
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            mouse: e.pointerType === 'mouse',
            left: box.scrollLeft,
            top: box.scrollTop,
          }
        }}
        onPointerMove={(e) => {
          const start = drag.current
          if (!start || !e.buttons) return
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y
          if (Math.hypot(dx, dy) > 8) moved.current = true
          if (moved.current && start.mouse) e.currentTarget.scrollTo(start.left - dx, start.top - dy)
        }}
        onPointerUp={() => {
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
          moved.current = true
        }}
        onClickCapture={(e) => {
          if (e.detail && moved.current) e.stopPropagation()
        }}
      >
        <div style={{ width: (width + 8) * zoom, height: (height + 28) * zoom, margin: 'auto' }}>
          <div className={'board ' + game} style={{ width, height, transform: 'scale(' + zoom + ')' }}>
            {game !== 'chomp' && game !== 'divisor' && (
              <svg width={width} height={height} aria-hidden="true">
                {poset.covers.map(([a, b]) => {
                  const from = points.get(a)!,
                    to = points.get(b)!
                  return visible(a) && visible(b) ? (
                    <path
                      key={a + '-' + b}
                      d={path(from, to, points)}
                      fill="none"
                      strokeLinejoin="round"
                      stroke="#97775a"
                      strokeWidth="3"
                    />
                  ) : null
                })}
              </svg>
            )}
            {ghosts &&
              ids.map((id) => {
                const before = !board.nodes.includes(id)
                if (!before && visible(id)) return null
                const { x, y } = points.get(id)!
                return (
                  <span
                    key={id}
                    aria-label={(before ? '出題前に除去 ' : '仮に除去 ') + id}
                    className={'ghost' + (before ? '' : ' temporary')}
                    style={{ left: x, top: y }}
                  >
                    {before ? '' : '仮'}
                    {id}
                  </span>
                )
              })}
            {board.nodes.map((id) => {
              const { x, y } = points.get(id)!
              const bit = poset.bit(id)
              const poison = !!(bit & poset.poison)
              return (
                visible(id) && (
                  <button
                    key={id}
                    style={{ left: x, top: y }}
                    className={[
                      'piece',
                      parameter && highlights(parameter, id, board) ? 'target' : '',
                      winners?.includes(id) ? 'winning' : '',
                      mine === id ? 'mine' : '',
                      poison ? 'poison' : '',
                      preview & bit ? 'preview' : '',
                      chosen.includes(id) ? 'chosen' : '',
                      selected === id ? 'picked' : '',
                      marks.includes(id) ? 'marked' : '',
                    ].join(' ')}
                    data-mark={symbols[id]}
                    aria-description={symbols[id]}
                    aria-label={(poison ? '毒 ' : '') + pretty(game, id)}
                    aria-pressed={id === selected || chosen.includes(id)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHover(id)
                    }}
                    onPointerLeave={() => setHover('')}
                    onClick={() => {
                      setHover('')
                      select(id)
                    }}
                  >
                    {poison ? '毒' : game === 'chomp' ? '' : id.split(':').at(-1)}
                  </button>
                )
              )
            })}
            {board.piles?.map((pile, i) => (
              <small
                className={parameter && i === board.piles!.length - 1 ? 'target' : ''}
                key={i}
                style={{ left: pile.length ? points.get(pile[0]!)!.x : width - 30 }}
              >
                山{i + 1}
              </small>
            ))}
          </div>
        </div>
      </div>
      <div className="caption">
        {preview !== 0n
          ? preview & poset.poison
            ? '毒を取ると即負けです'
            : pretty(game, focus) + ' を選ぶと ' + poset.ids(preview).length + '個消えます'
          : '駒を選ぶと消える範囲を確認できます'}
      </div>
    </div>
  )
}
