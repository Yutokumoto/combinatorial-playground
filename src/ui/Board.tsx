import { useState } from 'react'
import { ZoomIn, ZoomOut } from 'lucide-react'
import type { Poset } from '../core/poset'
import type { Board as Shape, Game } from '../puzzle/types'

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

interface Props {
  board: Shape
  game: Game
  poset: Poset
  remaining: bigint
  selected: string
  marks: string[]
  select: (id: string) => void
}

export function Board({ board, game, poset, remaining, selected, marks, select }: Props) {
  const [zoom, setZoom] = useState(1)
  const [hover, setHover] = useState('')
  const { points, width, height } = layout(board, game, poset)
  const focus = hover && poset.bit(hover) & remaining ? hover : selected
  const preview = focus && points.has(focus) ? poset.up(poset.bit(focus)) & remaining : 0n
  const visible = (id: string) => !!(poset.bit(id) & remaining)
  return (
    <div className="boardArea">
      <div className="zoom">
        <button aria-label="縮小" disabled={zoom <= 0.75} onClick={() => setZoom(zoom - 0.25)}>
          <ZoomOut size={16} />
        </button>
        <button aria-label="拡大" disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)}>
          <ZoomIn size={16} />
        </button>
      </div>
      <div className="scroll">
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
                      poison ? 'poison' : '',
                      preview & bit ? 'preview' : '',
                      selected === id ? 'picked' : '',
                      marks.includes(id) ? 'marked' : '',
                    ].join(' ')}
                    aria-label={(poison ? '毒 ' : '') + pretty(game, id)}
                    aria-pressed={id === selected}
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
              <small key={i} style={{ left: pile.length ? points.get(pile[0]!)!.x : width - 30 }}>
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
