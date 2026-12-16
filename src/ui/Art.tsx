import type { Setup } from '../puzzle/types'

const colors = [
  ['#e86c43', '#a24126', '#ffb48a'],
  ['#318378', '#18554d', '#8bc1a0'],
  ['#f3bc51', '#b77a2a', '#ffe19b'],
  ['#946146', '#59311f', '#cc936a'],
] as const

function Stack({ x, y, n, c, label }: { x: number; y: number; n: number; c: number; label?: string }) {
  const [top, side, shine] = colors[c]!
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <ellipse rx="19" ry="8" cy="6" fill="#754318" opacity=".13" />
      {Array.from({ length: n }, (_, i) => (
        <g key={i} transform={'translate(0 ' + -9 * i + ')'}>
          <path d="M-17 -6v6a17 8 0 0 0 34 0v-6" fill={side} />
          <ellipse cy="-6" rx="17" ry="8" fill={top} />
          <ellipse cy="-6" rx="13" ry="5.6" fill="none" stroke={shine} strokeWidth=".9" />
          <path d="M-12 1v4m4-3v4" stroke={shine} opacity=".36" strokeWidth="2" />
        </g>
      ))}
      {label && (
        <text y="-2" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">
          {label}
        </text>
      )}
    </g>
  )
}

function Network({ c = 1 }: { c?: number }) {
  return (
    <>
      <path d="M19 50L55 15L91 50M55 15V66" stroke="#72583b" strokeWidth="4" fill="none" />
      <Stack x={19} y={50} n={1} c={c} />
      <Stack x={55} y={66} n={1} c={c} />
      <Stack x={91} y={50} n={1} c={c} />
      <Stack x={55} y={15} n={1} c={2} />
    </>
  )
}
function Chocolate() {
  return (
    <g transform="translate(50 6) matrix(1 .54 -1 .54 0 0)">
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <g key={i} transform={'translate(' + (i % 4) * 22 + ' ' + Math.floor(i / 4) * 22 + ')'}>
          <path fill="#50301e" d="M0 0h21v21l5 5H5l-5-5Z" />
          <path fill="#734229" d="M21 0l5 5v21l-5-5Z" />
          <rect width="21" height="21" rx="2" fill="#aa6d46" />
          <path fill="#d69a69" d="M1 1h19l-4 4H5v11l-4 4Z" />
          <rect x="5" y="5" width="12" height="12" rx="1" fill="#935331" />
        </g>
      ))}
    </g>
  )
}
export function Art({ game }: { game: Setup['game'] }) {
  return (
    <svg viewBox="-5 -3 120 87" aria-hidden="true">
      {game === 'nim' ? (
        <>
          <Stack x={18} y={57} n={3} c={0} />
          <Stack x={55} y={66} n={6} c={1} />
          <Stack x={92} y={55} n={4} c={2} />
        </>
      ) : game === 'general' ? (
        <Network />
      ) : game === 'multi' ? (
        <>
          <g transform="translate(-4 25) scale(.55)">
            <Network />
          </g>
          <g transform="translate(54 7) scale(.55)">
            <Network c={0} />
          </g>
        </>
      ) : game === 'divisor' ? (
        <g transform="translate(-12 0) scale(1.22)">
          <Stack x={34} y={23} n={1} c={1} label="2" />
          <Stack x={73} y={23} n={1} c={0} label="3" />
          <Stack x={54} y={49} n={1} c={3} label="6" />
        </g>
      ) : game === 'chomp' ? (
        <Chocolate />
      ) : (
        <>
          <g transform="translate(37 1) scale(.68)">
            <Chocolate />
          </g>
          <Stack x={25} y={51} n={5} c={0} />
          <Stack x={56} y={67} n={3} c={1} />
          <Stack x={91} y={56} n={2} c={2} />
        </>
      )}
    </svg>
  )
}

export function Banner() {
  return (
    <svg className="banner" viewBox="0 0 380 146" aria-hidden="true">
      <path
        d="M5 101Q38 18 80 68T177 45T316 64Q377 80 369 24"
        fill="none"
        stroke="#cda879"
        strokeWidth="1.8"
        strokeDasharray="5 6"
      />
      <g transform="translate(27 6) scale(1.45)">
        <Chocolate />
      </g>
      <g transform="translate(231 14) scale(1.23) rotate(-10 55 43)">
        <Network />
      </g>
      <g transform="translate(138 30) scale(1.4)">
        <Stack x={22} y={58} n={4} c={2} />
        <Stack x={53} y={43} n={6} c={1} />
        <Stack x={60} y={68} n={3} c={0} />
      </g>
      <path fill="#df7039" d="M26 22l4 11 10 4-10 4-4 11-4-11-10-4 10-4Z" />
      <path fill="#e4a139" d="M336 94l4 11 10 4-10 4-4 11-4-11-10-4 10-4Z" />
      <circle cx="180" cy="21" r="5" fill="#368878" />
    </svg>
  )
}
