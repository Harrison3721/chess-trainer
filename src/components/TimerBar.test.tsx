import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TimerBar } from './TimerBar'

describe('TimerBar', () => {
  it('renders remaining seconds', () => {
    render(<TimerBar remaining={8} total={10} />)
    expect(screen.getByText('剩余 8 秒')).toBeInTheDocument()
  })
})
