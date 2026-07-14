import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import {
  classifyOpeningMove,
  mainLineForRepertoire,
  openingNodeById,
  openingNodes,
  openingRepertoires,
} from './openings'

describe('opening data', () => {
  it('contains 8 flat opening trees with at least 12 moves each', () => {
    expect(openingRepertoires).toHaveLength(8)
    for (const repertoire of openingRepertoires) {
      expect(mainLineForRepertoire(repertoire.id).length).toBeGreaterThanOrEqual(13)
    }
  })

  it('stores legal FEN values for every node', () => {
    for (const node of openingNodes) {
      expect(() => new Chess(node.fen)).not.toThrow()
    }
  })

  it('replays every child SAN from its parent FEN', () => {
    for (const node of openingNodes.filter((item) => item.parentId !== null)) {
      const parent = openingNodeById.get(node.parentId ?? '')
      expect(parent).toBeDefined()
      const chess = new Chess(parent?.fen)
      const move = chess.move(node.moveSan)
      expect(move?.san).toBe(node.moveSan)
      expect(chess.fen()).toBe(node.fen)
    }
  })

  it('has tree parent links without cycles', () => {
    for (const node of openingNodes) {
      const seen = new Set<string>()
      let current = node
      while (current.parentId) {
        expect(seen.has(current.id)).toBe(false)
        seen.add(current.id)
        const parent = openingNodeById.get(current.parentId)
        expect(parent).toBeDefined()
        current = parent!
      }
    }
  })
})

describe('classifyOpeningMove', () => {
  it('detects a very bad move from score loss', () => {
    expect(
      classifyOpeningMove({
        beforeFen: new Chess().fen(),
        playedSan: 'e4',
        bookSan: 'd4',
        bookScore: 260,
        playedScore: 0,
      }),
    ).toBe('badMove')
  })

  it('detects a playable off-book queen sortie', () => {
    const chess = new Chess()
    chess.move('e4')
    chess.move('e5')
    expect(
      classifyOpeningMove({
        beforeFen: chess.fen(),
        playedSan: 'Qh5',
        bookSan: 'Nf3',
        bookScore: 100,
        playedScore: 70,
      }),
    ).toBe('offBookPlayable')
  })

  it('accepts a legal move that scores at least as well as the book line', () => {
    expect(
      classifyOpeningMove({
        beforeFen: new Chess().fen(),
        playedSan: 'd4',
        bookSan: 'e4',
        bookScore: 80,
        playedScore: 90,
      }),
    ).toBe('transposesToGoodLine')
  })

  it('marks principled development as a reasonable recovery', () => {
    expect(
      classifyOpeningMove({
        beforeFen: new Chess().fen(),
        playedSan: 'Nf3',
        bookSan: 'e4',
        bookScore: 100,
        playedScore: 80,
      }),
    ).toBe('principledRecovery')
  })
})
