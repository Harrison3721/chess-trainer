import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BluetoothLobby } from './BluetoothLobby'

vi.mock('react-chessboard', () => ({
  Chessboard: ({ options }: { options: { boardOrientation: string; onSquareClick: (args: { square: string }) => void } }) => (
    <div data-testid="mock-board" data-orientation={options.boardOrientation}>
      {['e2', 'e4'].map((square) => (
        <button key={square} type="button" data-testid={`square-${square}`} onClick={() => options.onSquareClick({ square })}>
          {square}
        </button>
      ))}
    </div>
  ),
}))

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('BluetoothLobby', () => {
  it('renders the initial choices', () => {
    render(<BluetoothLobby />)
    expect(screen.getByText('本机作为房主')).toBeInTheDocument()
    expect(screen.getByText('本机作为对手')).toBeInTheDocument()
  })

  it('runs the host scan and connect flow', async () => {
    render(<BluetoothLobby />)
    fireEvent.click(screen.getByText('本机作为房主'))

    expect(await screen.findByText('Mock 对手手机')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Mock 对手手机'))

    await waitFor(() => expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'white'))
  })

  it('runs the guest waiting flow', async () => {
    render(<BluetoothLobby />)
    fireEvent.click(screen.getByText('本机作为对手'))

    expect(screen.getByText(/等待房主握手/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('mock-board')).toHaveAttribute('data-orientation', 'black'))
  })
})
