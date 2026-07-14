import { describe, expect, it } from 'vitest'
import { hungPiecePuzzles } from './hungPiecePuzzles'

describe('hungPiecePuzzles', () => {
  it('contains at least fifteen hanging piece exercises', () => {
    expect(hungPiecePuzzles.length).toBeGreaterThanOrEqual(15)
  })
})
