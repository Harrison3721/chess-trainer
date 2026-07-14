import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChessBoard } from './ChessBoard'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { onSquareClick: (args: { square: string; piece: unknown }) => void; squareStyles?: Record<string, CSSProperties> } }) => {
    const squares = ['e2', 'e4', 'e7', 'g1']
    return (
      <div data-testid="mock-board">
        {squares.map((square) => (
          <button
            key={square}
            type="button"
            data-testid={`square-${square}`}
            style={options.squareStyles?.[square]}
            onClick={() => options.onSquareClick({ square, piece: null })}
          >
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

describe('ChessBoard', () => {
  it('renders a board', () => {
    render(<ChessBoard fen="start" onMove={() => true} />)
    expect(screen.getByTestId('mock-board')).toBeInTheDocument()
  })

  it('selects a source square and highlights legal moves', () => {
    render(<ChessBoard fen="start" onMove={() => true} />)
    fireEvent.click(screen.getByTestId('square-e2'))
    expect(screen.getByTestId('square-e4')).toHaveStyle({ backgroundColor: 'rgba(34, 197, 94, 0.42)' })
  })

  it('moves by clicking source then target', () => {
    const onMove = vi.fn(() => true)
    render(<ChessBoard fen="start" onMove={onMove} />)

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))

    expect(onMove).toHaveBeenCalledWith('e2', 'e4', undefined)
  })

  it('shows chinese feedback for a rejected legal move', () => {
    render(<ChessBoard fen="start" onMove={() => false} />)

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))

    expect(screen.getByText('送子给对方吃了')).toBeInTheDocument()
    expect(screen.getByTestId('square-e4')).toHaveStyle({ backgroundColor: 'rgba(239, 68, 68, 0.75)' })
  })

  it('shows chinese feedback for an illegal occupied target', () => {
    render(<ChessBoard fen="start" onMove={() => true} />)

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e7'))

    expect(screen.getByText('不在合法目标')).toBeInTheDocument()
    expect(screen.getByTestId('square-e7')).toHaveStyle({ backgroundColor: 'rgba(239, 68, 68, 0.75)' })
  })
})
