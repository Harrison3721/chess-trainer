import { describe, expect, it } from 'vitest'
import { deserializePassPlay, serializePassPlay, swapOrientation } from './passPlay'

describe('passPlay', () => {
  it('swaps board orientation', () => {
    expect(swapOrientation('white')).toBe('black')
    expect(swapOrientation('black')).toBe('white')
  })

  it('serializes JSON PGN and reads it back', () => {
    const pgn = serializePassPlay([{ san: 'e4', fen: 'fen-after-e4', from: 'e2', to: 'e4', color: 'white' }])
    const parsed = deserializePassPlay(pgn)

    expect(parsed.format).toBe('chess-coach-passplay-json')
    expect(parsed.moves).toEqual([{ san: 'e4', fen: 'fen-after-e4', from: 'e2', to: 'e4', color: 'white' }])
  })
})
