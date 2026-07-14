import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CSSProperties } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PgnReviewer } from './PgnReviewer'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { position: string; squareStyles?: Record<string, CSSProperties> } }) => (
    <div data-testid="mock-board" data-position={options.position}>
      board
    </div>
  ),
}))

afterEach(() => {
  cleanup()
})

describe('PgnReviewer', () => {
  it('renders and parses PGN', () => {
    render(<PgnReviewer />)
    fireEvent.click(screen.getByText('解析'))
    expect(screen.getByText('e4')).toBeInTheDocument()
    expect(screen.getByText('Nf6')).toBeInTheDocument()
  })

  it('steps forward and backward through the game', () => {
    render(<PgnReviewer />)
    fireEvent.click(screen.getByText('解析'))
    fireEvent.click(screen.getByText('下一步'))
    expect(screen.getByText('1/8')).toBeInTheDocument()
    fireEvent.click(screen.getByText('上一步'))
    expect(screen.getByText('0/8')).toBeInTheDocument()
  })

  it('jumps to a selected half-move', () => {
    render(<PgnReviewer />)
    fireEvent.click(screen.getByText('解析'))
    fireEvent.click(screen.getByRole('button', { name: '跳到第 3 半回合' }))
    expect(screen.getByText('3/8')).toBeInTheDocument()
  })
})
