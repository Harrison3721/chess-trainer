import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PassAndPlay } from './PassAndPlay'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { boardOrientation: string; onSquareClick: (args: { square: string }) => void } }) => {
    const squares = ['e2', 'e4', 'e7', 'e5', 'f2', 'f3', 'g2', 'g4', 'd8', 'h4']
    return (
      <div data-testid="mock-board" data-orientation={options.boardOrientation}>
        {squares.map((square) => (
          <button key={square} type="button" data-testid={`square-${square}`} onClick={() => options.onSquareClick({ square })}>
            {square}
          </button>
        ))}
      </div>
    )
  },
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('PassAndPlay', () => {
  it('renders the setup screen', () => {
    render(<PassAndPlay />)
    expect(screen.getByText('开始本地双人')).toBeInTheDocument()
  })

  it('moves by source and target then shows handoff and flips orientation', () => {
    render(<PassAndPlay />)
    fireEvent.click(screen.getByText('开始本地双人'))
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'white')

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e4'))

    expect(screen.getByText('已轮到黑方，点击继续')).toBeInTheDocument()
    fireEvent.click(screen.getByText('继续'))
    expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'black')
  })

  it('detects terminal positions and saves the JSON PGN', async () => {
    const onReviewSaved = vi.fn()
    render(<PassAndPlay onReviewSaved={onReviewSaved} />)
    fireEvent.click(screen.getByText('开始本地双人'))

    fireEvent.click(screen.getByTestId('square-f2'))
    fireEvent.click(screen.getByTestId('square-f3'))
    fireEvent.click(screen.getByText('继续'))
    fireEvent.click(screen.getByTestId('square-e7'))
    fireEvent.click(screen.getByTestId('square-e5'))
    fireEvent.click(screen.getByText('继续'))
    fireEvent.click(screen.getByTestId('square-g2'))
    fireEvent.click(screen.getByTestId('square-g4'))
    fireEvent.click(screen.getByText('继续'))
    fireEvent.click(screen.getByTestId('square-d8'))
    fireEvent.click(screen.getByTestId('square-h4'))

    expect(screen.getByText(/将死获胜/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('保存对局'))

    await waitFor(() => expect(onReviewSaved).toHaveBeenCalled())
    expect(localStorage.getItem('chess-coach-passplay-games')).toContain('chess-coach-passplay-json')
    expect((screen.getByLabelText('完整 PGN') as HTMLTextAreaElement).value).toContain('Qh4#')
  })
})
