import { chomp, divisor, sum } from './boards'
import type { Board, Question } from './types'

export interface Challenge extends Question {
  version: number
  title: string
  theme: string
  reason: string
  rectangle?: string
  related?: string
}
const chocolate = '選んだマスと右・下・右下を取ります。左上の毒を取ると負け。'
function puzzle(
  id: string,
  title: string,
  theme: string,
  reason: string,
  level: number,
  game: Question['game'],
  format: Question['format'],
  board: Board,
  rule: string,
): Challenge {
  return {
    id,
    version: 1,
    level,
    game,
    format,
    title,
    theme,
    reason,
    rule,
    seed: 0,
    generator: 'fixed-v1',
    parameter: '',
    variants: [{ value: '', board }],
  }
}
export const catalog: Challenge[] = []
for (const [h, w, level] of [
  [2, 3, 1],
  [4, 4, 2],
  [3, 5, 3],
  [4, 6, 4],
  [5, 7, 5],
  [6, 6, 2],
] as const) {
  const size = h + '×' + w
  const theme = h === 2 ? '2行の定石' : h === w ? '対称性' : '長方形の探索'
  const reason =
    h === 2
      ? '上下の長さの差に注目する導入。'
      : h === w
        ? '対称な応手を考え、サイズを変えて確かめる。'
        : '正方形・2行の手筋だけでは直接決まらない形を比較する。'
  for (const f of ['best', 'all'] as const)
    catalog.push({
      ...puzzle(
        'rect-' + h + 'x' + w + '-' + f,
        size,
        theme,
        reason,
        level,
        'chomp',
        f,
        chomp(Array(h).fill(w)),
        chocolate,
      ),
      rectangle: size,
    })
}
for (const [id, rows, related, format, level, theme, reason] of [
  ['step-a', [5, 3, 3, 2], '4×6', 'judge', 4, '一手の差', '下段だけ異なる姉妹局面と読み比べる。'],
  ['step-b', [5, 3, 3, 1], '4×6', 'judge', 4, '一手の差', '末端の一マスの有無と応手を比較する。'],
  [
    'stairs',
    [6, 4, 3, 3, 2, 1],
    '6×6',
    'all',
    5,
    '定石の複合',
    '一列目の切り方と中央の切り方を比較する。',
  ],
  ['deep', [7, 5, 3, 2], '5×7', 'all', 5, '多段形', '段差をまたぐ手と端を削る手を網羅する。'],
  [
    'fork',
    [6, 5, 2, 2, 1],
    '5×7',
    'all',
    5,
    '定石の複合',
    '異なる方向から既知の形へ帰着できるか検討する。',
  ],
  ['mirror', [5, 4, 3, 2, 1], '6×6', 'all', 4, '対称性', '対角線上と対角線外を区別して列挙する。'],
] as const)
  catalog.push({
    ...puzzle(
      id,
      '段形 ' + rows.join('・'),
      theme,
      reason,
      level,
      'chomp',
      format,
      chomp([...rows]),
      chocolate,
    ),
    related,
  })
const chain = (n: number): Board => {
  const nodes = Array.from({ length: n }, (_, i) => String(i + 1))
  return { nodes, relations: nodes.slice(1).map((x, i) => [nodes[i]!, x]) }
}
catalog.push(
  puzzle(
    'nim-pairs',
    '対のある五山',
    '直和',
    '等しい山が複数あるときに各山の着手を区別する。',
    3,
    'nim',
    'all',
    sum([3, 2, 2, 3, 1].map(chain)),
    '1つの山の選んだ石と上の石を取ります。',
  ),
  puzzle(
    'multi-five',
    '同じ大きさの二山',
    '直和',
    '同数の駒でも分岐した山と鎖で値が変わるかを調べる。',
    4,
    'multi',
    'piles',
    sum([
      {
        nodes: [...'ABCDE'],
        relations: [
          ['A', 'B'],
          ['A', 'C'],
          ['A', 'E'],
          ['C', 'D'],
        ],
      },
      chain(5),
    ]),
    '1つの山で選んだ駒とその上を取ります。',
  ),
  puzzle(
    'root-merge',
    '合流と鎖',
    '独立成分',
    '共有する上の駒を二重に数えずに分解する。',
    4,
    'general',
    'all',
    {
      nodes: [...'ABCDEFGR'],
      poison: ['R'],
      relations: [
        ['A', 'C'],
        ['B', 'C'],
        ['D', 'E'],
        ['E', 'F'],
        ['A', 'G'],
        ['R', 'A'],
        ['R', 'B'],
        ['R', 'D'],
      ],
    },
    '駒とその上を取ります。毒 R を取ると負け。',
  ),
  puzzle(
    'd72',
    '72の途中局面',
    '順序イデアル',
    '倍数を取り除いた後の素因数の関係を追う。',
    4,
    'divisor',
    'best',
    { ...divisor(['1', '2', '3', '4', '6', '8', '9', '12', '18', '24']), dividend: 72 },
    '数とその倍数を取ります。毒の1を取ると負け。',
  ),
)
