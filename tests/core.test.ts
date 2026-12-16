import { describe, expect, it } from 'vitest'
import { deserialize, legalMoves, move, stateKey } from '../src/core/game'
import { MAX_NODES, Poset, directSum } from '../src/core/poset'
import { analyze, outcome } from '../src/analysis/solver'
import { reference } from '../src/analysis/reference'
import { chain, exact } from './helpers'

describe('finite order', () => {
  it('closes unsorted input and reduces redundant edges, preserving isolates', () => {
    const game = new Poset({
      nodes: ['d', 'b', 'a', 'c', 'z'],
      relations: [
        ['a', 'b'],
        ['b', 'd'],
        ['a', 'c'],
        ['c', 'd'],
        ['a', 'd'],
        ['a', 'b'],
      ],
    })
    expect(game.covers).toEqual([
      ['b', 'd'],
      ['a', 'b'],
      ['a', 'c'],
      ['c', 'd'],
    ])
    expect(game.ids(game.up(game.bit('a')))).toEqual(['d', 'b', 'a', 'c'])
    expect(game.ids(game.down(game.bit('d')))).toEqual(['d', 'b', 'a', 'c'])
    expect(game.up(game.bit('z'))).toBe(game.bit('z'))
    const result = move(game, game.all, 'b')
    expect(result).toEqual({
      kind: 'continue',
      removed: game.mask(['d', 'b']),
      remaining: game.mask(['a', 'c', 'z']),
    })
    if (result.kind !== 'continue') throw new Error()
    expect(legalMoves(game, result.remaining)).toEqual(['a', 'c', 'z'])
    expect(() => move(game, result.remaining, 'b')).toThrow()
    expect(() => move(game, game.all, 'unknown')).toThrow()
  })

  it('rejects malformed definitions and oversized compositions', () => {
    const def = chain(3)
    for (const invalid of [
      { nodes: ['a', 'a'] },
      { nodes: [' '] },
      { nodes: [1] },
      { relations: [['0', '0']] },
      { relations: [['0', 'x']] },
      { relations: [['0']] },
      { relations: [...def.relations, ['2', '0']] },
      { poison: ['1', '1'] },
      { poison: ['x'] },
      { nodes: chain(MAX_NODES + 1).nodes },
    ]) {
      expect(() => new Poset({ ...def, ...invalid } as typeof def)).toThrow()
    }
    const heap = new Poset(chain(129))
    expect(() => directSum([heap, heap])).toThrow()
  })

  it('validates ideals, poison retention, masks and serialized states', () => {
    const game = new Poset({ ...chain(4), poison: ['1'] })
    for (const invalid of [-1n, 0n, 1n, 2n, 11n, 31n]) {
      expect(() => analyze(game, invalid)).toThrow()
    }
    const key = stateKey(game, 7n)
    const copy = deserialize(key)
    expect(stateKey(copy.game, copy.remaining)).toBe(key)
    expect(key).not.toBe(stateKey(game))
    expect(key).not.toBe(stateKey(new Poset(chain(4)), 7n))
    for (const bad of [
      { schemaVersion: 2 },
      { rules: 'misere' },
      { remaining: ['0', '0'] },
      { remaining: ['3'] },
      { remaining: ['?'] },
      { relations: [['0', '0']] },
    ]) {
      expect(() => deserialize(JSON.stringify({ ...JSON.parse(key), ...bad }))).toThrow()
    }
  })

  it('preserves exact IDs and bits above 32 and 64', () => {
    const nodes = Array.from({ length: 70 }, (_, i) => String(10n ** 30n + BigInt(i)))
    const game = new Poset({ nodes, relations: [], poison: [nodes[65]!] })
    nodes.reverse()
    expect(game.poison).toBe(1n << 65n)
    expect(game.all).toBe((1n << 70n) - 1n)
    expect(move(game, game.all, nodes[0]!)).toMatchObject({ removed: 1n << 69n })
    expect(exact(game).wins).toEqual(game.ids(game.all ^ game.poison))
  })
})

describe('normal play and poison', () => {
  it('distinguishes no moves, a forced loss, and the two terminal transitions', () => {
    const empty = directSum([])
    expect(legalMoves(empty)).toEqual([])
    expect(exact(empty)).toEqual({ status: 'complete', sg: 0, pn: 'P', wins: [], options: [] })
    const single = new Poset(chain(1))
    expect(move(single, 1n, '0')).toEqual({ kind: 'empty', removed: 1n, remaining: 0n, winner: 'mover' })
    const poison = new Poset({ ...chain(1), poison: ['0'] })
    expect(legalMoves(poison)).toEqual(['0'])
    expect(move(poison, 1n, '0')).toEqual({ kind: 'poison', removed: 1n, winner: 'opponent' })
    expect(exact(poison)).toEqual({
      status: 'complete',
      sg: 0,
      pn: 'P',
      wins: [],
      options: [{ id: '0', kind: 'poison' }],
    })
  })

  it('treats indirect and multiple poisons as global losses, including mixed sums', () => {
    const board = new Poset({ ...chain(5), poison: ['1', '3'] })
    const sum = directSum([board, new Poset(chain(2))])
    expect(sum.ids(sum.fixed)).toEqual(['0:0', '0:1', '0:2', '0:3'])
    expect(move(sum, sum.all, '0:2')).toEqual({
      kind: 'poison',
      winner: 'opponent',
      removed: sum.mask(['0:2', '0:3', '0:4']),
    })
    expect(exact(sum).options.slice(0, 4)).toEqual(
      sum.ids(sum.fixed).map((id) => ({ id, kind: 'poison' })),
    )
    expect(exact(sum)).toMatchObject({ sg: 3, wins: ['1:1'] })
    const safe = move(board, board.all, '4')
    expect(safe).toEqual({ kind: 'continue', removed: 16n, remaining: board.fixed })
    expect(outcome(board, board.fixed)).toBe('P')
  })

  it('finds all winning moves after splitting a connected heap', () => {
    const def = {
      nodes: ['a', 'b', 'c'],
      relations: [
        ['a', 'c'],
        ['b', 'c'],
      ],
    } as const
    const game = new Poset(def)
    expect(reference(def)).toEqual({ sg: 2, pn: 'N', wins: ['c'] })
    expect(exact(game)).toMatchObject(reference(def))
    expect(exact(game, 3n)).toMatchObject({ sg: 0, pn: 'P', wins: [] })
  })

  it('checks known nimbers and winners for chains and antichains', () => {
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 33, 64, 97]) {
      const def = chain(n)
      const antichain = { ...def, relations: [] }
      for (const [board, sg, wins] of [
        [def, n, n ? ['0'] : []],
        [antichain, n % 2, n % 2 ? def.nodes : []],
      ] as const) {
        const game = new Poset(board)
        const expected = { sg, wins, pn: sg ? 'N' : 'P' }
        expect(exact(game)).toMatchObject(expected)
        expect(outcome(game)).toBe(expected.pn)
        if (n <= 10) expect(reference(board)).toEqual(expected)
      }
    }
  })

  it('uses whole-position XOR for repeated IDs and independent heaps', () => {
    for (const sizes of [
      [0, 0],
      [1, 2, 3],
      [2, 2],
      [3, 4, 5],
      [33, 64, 1],
    ]) {
      const game = directSum(sizes.map((n) => new Poset(chain(n))))
      const sg = sizes.reduce((a, b) => a ^ b, 0)
      const wins = sizes.flatMap((n, i) => ((n ^ sg) < n ? [i + ':' + (n ^ sg)] : []))
      expect(exact(game)).toMatchObject({ sg, wins })
      expect(outcome(game)).toBe(sg ? 'N' : 'P')
    }
  })

  it('does not promote incomplete evidence to exact results', () => {
    const game = new Poset(chain(5))
    expect(outcome(game, game.all, 0)).toBe('unknown')
    expect(outcome(game, game.all, 1)).toBe('N')
    expect(analyze(game, game.all, 0)).toEqual({
      status: 'partial',
      pn: 'N',
      wins: ['0'],
      options: [{ id: '0', kind: 'safe', sg: 0, pn: 'P' }],
    })
    const pair = new Poset({ nodes: ['x', 'y'], relations: [] })
    expect(analyze(pair, pair.all, 0)).toEqual({ status: 'unknown' })
    expect(outcome(pair, pair.all, 1)).toBe('unknown')
    expect(exact(pair).pn).toBe('P')
    expect(() => outcome(pair, pair.all, NaN)).toThrow()
  })
})
