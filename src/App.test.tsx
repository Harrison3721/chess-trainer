import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('react-chessboard', () => ({
  Chessboard: () => <div data-testid="mock-board">board</div>,
}))

describe('App', () => {
  it('renders the main chinese coaching flow', () => {
    render(<App />)
    expect(screen.getByText('中文国际象棋教学 App')).toBeInTheDocument()
    expect(screen.getByText('开始综合评估')).toBeInTheDocument()
    expect(screen.getByText('首次综合评估')).toBeInTheDocument()
  })
})
