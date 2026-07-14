import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OpeningTrainer } from './OpeningTrainer'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { onSquareClick: (args: { square: string; piece: unknown }) => void; squareStyles?: Record<string, CSSProperties> } }) => {
    const squares = ['e2', 'e4', 'g1', 'f3', 'd2', 'd4']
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

describe('OpeningTrainer', () => {
  it('renders the personal opening trainer', () => {
    render(<OpeningTrainer />)
    expect(screen.getAllByText('白方 意大利开局').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('按顺序记忆')).toBeInTheDocument()
  })

  it('advances sequence memory and shows move purpose', () => {
    render(<OpeningTrainer />)
    fireEvent.click(screen.getByText('显示下一步和目的'))
    expect(screen.getByText('e4：争夺中心并打开子力发展路线。')).toBeInTheDocument()
  })

  it('records a random quiz click', () => {
    const onAttempt = vi.fn()
    render(<OpeningTrainer onAttempt={onAttempt} />)
    fireEvent.click(screen.getByText('随机抽查'))
    fireEvent.click(screen.getByRole('button', { name: /e4.*争夺中心/ }))
    expect(onAttempt).toHaveBeenCalledWith(expect.objectContaining({ mode: 'quiz', correct: true, moveSan: 'e4' }))
  })
})
