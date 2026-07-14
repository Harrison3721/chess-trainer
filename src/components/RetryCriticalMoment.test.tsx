import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { findFirstBlunder } from '../lib/retryCritical'
import type { GameAudit } from '../types'
import { RetryCriticalMoment } from './RetryCriticalMoment'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { onSquareClick: (args: { square: string; piece: unknown }) => void; squareStyles?: Record<string, CSSProperties> } }) => {
    const squares = ['e2', 'e4', 'g1', 'h3', 'd2', 'd4']
    return (
      <div data-testid="mock-board">
        {squares.map((square) => (
          <button key={square} type="button" data-testid={`square-${square}`} onClick={() => options.onSquareClick({ square, piece: null })}>
            {square}
          </button>
        ))}
      </div>
    )
  },
}))

afterEach(() => {
  cleanup()
})

const blunderAudit: GameAudit = {
  moveNumber: 1,
  san: 'Nh3',
  beforeFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  afterFen: 'rnbqkbnr/pppppppp/8/8/8/7N/PPPPPPPP/RNBQKB1R b KQkq - 1 1',
  bestMove: 'e4',
  playedScore: -200,
  bestScore: 40,
  issue: 'blunder',
  issueType: 'pieceSafety',
  explanation: '测试',
  elapsedMs: 1000,
}

describe('RetryCriticalMoment', () => {
  it('identifies the first blunder', () => {
    expect(findFirstBlunder([{ ...blunderAudit, issue: 'ok' }, blunderAudit])).toBe(blunderAudit)
  })

  it('passes when the user plays the best move', () => {
    const onComplete = vi.fn()
    render(<RetryCriticalMoment audits={[blunderAudit]} onComplete={onComplete} />)
    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))
    expect(screen.getByText('正确，这步就应该是 e4。')).toBeInTheDocument()
    expect(onComplete).toHaveBeenCalledWith(expect.objectContaining({ passedOn: 'first' }))
  })

  it('compares engine score when the user plays another move', () => {
    render(<RetryCriticalMoment audits={[blunderAudit]} />)
    fireEvent.click(screen.getByTestId('square-d2'))
    fireEvent.click(screen.getByTestId('square-d4'))
    expect(screen.getByText(/比原着法/)).toBeInTheDocument()
    expect(screen.getByText('再来一次')).toBeInTheDocument()
  })
})
