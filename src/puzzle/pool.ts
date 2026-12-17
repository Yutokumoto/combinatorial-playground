// Prechecked Ferrers boards, including non-rectangular P positions. These
// are seeds for selection, never an authority on grading. The worker checks
// all answers again with the same limits as its generated candidates.
export const chompPool: [number[], string[]][] = [
  [[2, 1], []],
  [[2, 2], ['2,2']],
  [[3, 2], []],
  [[3, 3], ['2,3']],
  [[3, 1, 1], []],
  [
    [3, 2, 1],
    ['1,3', '2,2', '3,1'],
  ],
  [
    [4, 3, 2],
    ['2,3', '3,1'],
  ],
  [
    [4, 2, 2, 1],
    ['1,3', '2,2', '4,1'],
  ],
  [[5, 3, 3, 2], []],
  [[5, 5, 2, 2], []],
  [[7, 4, 4, 2], []],
  [[7, 5, 3, 2], []],
  [[7, 5, 5, 4], []],
  [[6, 4, 4, 3, 1], ['1,3']],
  [
    [6, 5, 2, 2, 1],
    ['1,3', '3,1'],
  ],
  [[6, 6, 4, 2, 1], ['1,3']],
  [
    [6, 4, 3, 3, 2, 1],
    ['1,3', '2,2', '6,1'],
  ],
  [[7, 5, 5, 3, 2, 1], ['1,3']],
]
