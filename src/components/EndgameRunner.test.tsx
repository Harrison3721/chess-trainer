import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Chess } from 'chess.js'
import type { EndgameScenario } from '../types'
import { chooseEngineMove } from '../lib/engine'
import { summarizeEndgameRun } from '../lib/endgame'
import { EndgameRunner } from './EndgameRunner'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { onSquareClick: (args: { square: string; piece: unknown }) => void; squareStyles?: Record<string, CSSProperties> } }) => {
    const squares = ['a1', 'a3', 'e2', 'e1', 'd1', 'd2', 'g1']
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

describe('EndgameRunner', () => {
  it('starts from FEN, lets the computer move first, and requires a player move before completion', async () => {
    const onComplete = vi.fn()
    const scenario: EndgameScenario = {
      id: 'runner-test',
      title: '车王胜单王',
      fen: '8/8/8/8/8/8/4k3/R5K1 w - - 0 1',
      goal: '赢棋',
      playerColor: 'black',
      moveBudget: 2,
      difficulty: 3,
    }

    render(<EndgameRunner scenario={scenario} onComplete={onComplete} />)
    expect(screen.getByText('电脑回合。 已用 0/2 步。')).toBeInTheDocument()
    expect(onComplete).not.toHaveBeenCalled()

    await waitFor(() => expect(screen.getByText('轮到你走。 已用 1/2 步。')).toBeInTheDocument())
    expect(onComplete).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('square-e2'))
    fireEvent.click(screen.getByTestId('square-e1'))

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1))
    expect(onComplete.mock.calls[0][0]).toMatchObject({
      scenarioId: 'runner-test',
      outcome: 'draw',
      movesUsed: 2,
      completionReason: 'moveBudget',
      fromWinningToDraw: true,
    })
  })

  it('summarizes completion, wins, holds, forced draws and mistakes', () => {
    const summary = summarizeEndgameRun([
      { scenarioId: 'a', outcome: 'win', elapsedSec: 20, movesUsed: 5, goal: 'win' },
      { scenarioId: 'b', outcome: 'draw', elapsedSec: 30, movesUsed: 8, goal: 'draw', forcedDraw: true },
      { scenarioId: 'c', outcome: 'draw', elapsedSec: 40, movesUsed: 12, goal: 'win', fromWinningToDraw: true },
      { scenarioId: 'd', outcome: 'loss', elapsedSec: 40, movesUsed: 12, goal: 'win' },
    ])

    expect(summary.completed).toBe(4)
    expect(summary.wins).toBe(1)
    expect(summary.holds).toBe(1)
    expect(summary.forcedDraws).toBe(1)
    expect(summary.mistakes).toBe(2)
  })

  it('finds a queen-and-king mate in a won endgame position', () => {
    const chess = new Chess('7k/6Q1/6K1/8/8/8/8/8 w - - 0 1')
    const move = chooseEngineMove(chess, 3, 'endgame')
    expect(move?.san).toContain('#')
    chess.move(move!)
    expect(chess.isCheckmate()).toBe(true)
  })
})
