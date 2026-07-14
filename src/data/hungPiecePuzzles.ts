import { Chess } from 'chess.js'
import { tacticPuzzles } from './course'
import { findHangingPieces } from '../lib/safetyCheck'

export interface HungPiecePuzzle {
  id: string
  title: string
  fen: string
  source: 'tactic' | 'generated'
}

const generatedFens = [
  '4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1',
  '4k3/8/2n5/8/4B3/8/8/4K3 w - - 0 1',
  '4k3/8/8/8/3r4/3P4/8/4K3 w - - 0 1',
  '4k3/8/8/2b5/8/4R3/8/4K3 w - - 0 1',
  '4k3/8/5n2/8/3Q4/8/8/4K3 w - - 0 1',
  '4k3/8/8/8/3q4/8/4R3/4K3 w - - 0 1',
  '4k3/8/8/3p4/4N3/8/8/4K3 w - - 0 1',
  '4k3/8/8/8/2r5/8/2B5/4K3 w - - 0 1',
  '4k3/8/8/1b6/8/3N4/8/4K3 w - - 0 1',
  '4k3/8/8/8/6q1/8/6R1/4K3 w - - 0 1',
  '4k3/8/8/8/r7/8/B7/4K3 w - - 0 1',
  '4k3/8/7b/8/8/4N3/8/4K3 w - - 0 1',
  '4k3/8/8/8/7r/8/7N/4K3 w - - 0 1',
  '4k3/6b1/8/8/3R4/8/8/4K3 w - - 0 1',
  '4k3/8/1q6/8/8/8/1R6/4K3 w - - 0 1',
  '4k3/8/5n2/3P4/8/8/8/4K3 w - - 0 1',
]

const generated = generatedFens.map((fen, index) => ({
  id: `hung-generated-${index + 1}`,
  title: `静态漏子局面 ${index + 1}`,
  fen,
  source: 'generated' as const,
}))

const manual = tacticPuzzles
  .filter((puzzle) => puzzle.difficulty <= 2)
  .slice(0, 8)
  .map((puzzle) => ({
    id: `hung-${puzzle.id}`,
    title: puzzle.title,
    fen: puzzle.fen,
    source: 'tactic' as const,
  }))

export const hungPiecePuzzles: HungPiecePuzzle[] = [...manual, ...generated].filter((puzzle) => {
  const chess = new Chess(puzzle.fen)
  return findHangingPieces(chess).length > 0
})
