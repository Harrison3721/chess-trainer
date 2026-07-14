import { Chess, validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { tacticPuzzles } from './course'

const minimumCategoryCounts: Record<string, number> = {
  一步将死: 5,
  两步将死: 5,
  三步将死: 5,
  捉双: 5,
  牵制: 5,
  串击: 4,
  闪击: 4,
  消除防守: 4,
  引离: 4,
  底线将死: 4,
  中间着: 4,
  交换组合: 3,
  过载: 3,
  闷杀: 3,
  后象配合将死: 3,
  车马配合将死: 3,
}

const directMateCategories = new Set([
  '一步将死',
  '底线将死',
  '闷杀',
  '后象配合将死',
  '车马配合将死',
])

describe('tacticPuzzles', () => {
  it('contains at least 60 puzzles with required category coverage', () => {
    expect(tacticPuzzles.length).toBeGreaterThanOrEqual(60)

    for (const [category, minimum] of Object.entries(minimumCategoryCounts)) {
      expect(tacticPuzzles.filter((puzzle) => puzzle.category === category).length).toBeGreaterThanOrEqual(minimum)
    }
  })

  it('has valid FEN strings and legal solutions', () => {
    for (const puzzle of tacticPuzzles) {
      const fenResult = validateFen(puzzle.fen)
      expect(fenResult.ok, `${puzzle.id} FEN: ${fenResult.error ?? ''}`).toBe(true)

      const chess = new Chess(puzzle.fen)
      const solutionMoves = puzzle.solution.split(' ')
      for (const san of solutionMoves) {
        const move = chess.move(san)
        expect(move, `${puzzle.id} solution ${san}`).not.toBeNull()
      }
      expect(validateFen(chess.fen()).ok, `${puzzle.id} resulting FEN`).toBe(true)
      expect(puzzle.metricFocus, `${puzzle.id} metricFocus`).toBeTruthy()
      expect(puzzle.difficulty, `${puzzle.id} difficulty`).toBeGreaterThanOrEqual(1)

      if (directMateCategories.has(puzzle.category)) {
        expect(chess.isCheckmate(), `${puzzle.id} should end in checkmate`).toBe(true)
      }

      if ((puzzle.category === '两步将死' || puzzle.category === '三步将死') && solutionMoves.length === 1) {
        expect(chess.isCheckmate(), `${puzzle.id} first move should not be immediate mate`).toBe(false)
      }
    }
  })
})
