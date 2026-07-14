import { describe, expect, it } from 'vitest'
import { parsePgn, serializePgn } from './pgn'

const ruyLopez = `1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 {This is the Ruy Lopez} 4. Ba4 Nf6 1-0`
const nagGame = `[Event "Training"]
[White "White"]
[Black "Black"]

1. d4 Nf6 $1 2. c4 e6 1/2-1/2`
const variationGame = `1. e4 (1. d4 d5) e5 2. Nf3 Nc6 3. Bb5 *`

describe('pgn helpers', () => {
  it('parses a commented real PGN mainline', () => {
    const parsed = parsePgn(ruyLopez)
    expect(parsed.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'])
    expect(parsed.result).toBe('1-0')
  })

  it('parses headers and ignores NAGs through chess.js', () => {
    const parsed = parsePgn(nagGame)
    expect(parsed.headers.Event).toBe('Training')
    expect(parsed.moves.map((move) => move.san)).toEqual(['d4', 'Nf6', 'c4', 'e6'])
    expect(parsed.result).toBe('1/2-1/2')
  })

  it('parses the mainline when PGN contains a variation branch', () => {
    const parsed = parsePgn(variationGame)
    expect(parsed.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])
    expect(parsed.result).toBe('*')
  })

  it('throws for illegal PGN', () => {
    expect(() => parsePgn('1. e4 e5 2. Ke2 Ke7 3. Ke3 Ke6 4. Ke4 Ke5')).toThrow()
  })

  it('serializes and parses back to the same SAN sequence', () => {
    const parsed = parsePgn(ruyLopez)
    const exported = serializePgn(parsed.moves, parsed.headers, parsed.result)
    const reparsed = parsePgn(exported)
    expect(reparsed.moves.map((move) => move.san)).toEqual(parsed.moves.map((move) => move.san))
    expect(reparsed.result).toBe(parsed.result)
  })
})
