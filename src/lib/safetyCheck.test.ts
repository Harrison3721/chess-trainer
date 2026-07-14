import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { analyzeThreats, findDefendedPieces, findHangingPieces } from './safetyCheck'

describe('safetyCheck', () => {
  it('recognizes that the opponent has given check', () => {
    const chess = new Chess('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1')
    expect(analyzeThreats(chess, { from: 'e8', to: 'e2' })).toMatchObject({
      kind: 'check',
      label: '将军',
    })
  })

  it('recognizes a direct capture threat', () => {
    const chess = new Chess('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1')
    const analysis = analyzeThreats(chess, { from: 'd8', to: 'd5' })
    expect(analysis.kind).toBe('capture')
    expect(analysis.moves).toContain('Qxe4+')
  })

  it('finds attacked pieces with no friendly defender', () => {
    const chess = new Chess('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1')
    expect(findHangingPieces(chess, 'w')).toEqual([
      expect.objectContaining({ square: 'e4', color: 'w', piece: '兵' }),
    ])
  })

  it('does not count a defended attacked piece as hanging', () => {
    const chess = new Chess('4k3/8/8/3q4/4P3/2N5/8/4K3 w - - 0 1')
    expect(findHangingPieces(chess, 'w')).toHaveLength(0)
    expect(findDefendedPieces(chess, 'w')).toEqual([
      expect.objectContaining({ square: 'e4', defenders: ['c3'] }),
    ])
  })
})
