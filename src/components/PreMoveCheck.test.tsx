import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PreMoveCheck } from './PreMoveCheck'
import type { PieceSafetyInfo, ThreatAnalysis } from '../lib/safetyCheck'

const threat: ThreatAnalysis = {
  kind: 'capture',
  label: '吃我某个子',
  explanation: '对方可以吃 e4。',
  moves: ['Qxe4+'],
}

const hangingPieces: PieceSafetyInfo[] = [
  { square: 'e4', color: 'w', piece: '兵', attackers: ['d5'], defenders: [] },
]

afterEach(() => {
  cleanup()
})

describe('PreMoveCheck', () => {
  it('renders the three safety questions', () => {
    render(<PreMoveCheck threat={threat} hangingPieces={hangingPieces} onPass={() => undefined} onFail={() => undefined} />)
    expect(screen.getByRole('dialog', { name: '走棋前检查' })).toBeInTheDocument()
    expect(screen.getByText('对方上一手威胁什么？')).toBeInTheDocument()
    expect(screen.getByLabelText('无保护子数量')).toBeInTheDocument()
    expect(screen.getByText('我已检查')).toBeInTheDocument()
  })

  it('rejects a wrong threat answer and explains the correct answer', () => {
    const onFail = vi.fn()
    render(<PreMoveCheck threat={threat} hangingPieces={hangingPieces} onPass={() => undefined} onFail={onFail} />)
    fireEvent.click(screen.getByLabelText('将军'))
    fireEvent.change(screen.getByLabelText('无保护子数量'), { target: { value: '1' } })
    fireEvent.click(screen.getByLabelText('我已检查'))
    fireEvent.click(screen.getByText('确认落子'))
    expect(onFail).toHaveBeenCalledWith(expect.stringContaining('正确答案是 吃我某个子'))
  })

  it('rejects a hanging piece count outside the tolerance', () => {
    const onFail = vi.fn()
    render(<PreMoveCheck threat={threat} hangingPieces={hangingPieces} onPass={() => undefined} onFail={onFail} />)
    fireEvent.click(screen.getByLabelText('吃我某个子'))
    fireEvent.change(screen.getByLabelText('无保护子数量'), { target: { value: '4' } })
    fireEvent.click(screen.getByLabelText('我已检查'))
    fireEvent.click(screen.getByText('确认落子'))
    expect(onFail).toHaveBeenCalledWith(expect.stringContaining('无保护子实际是 1 个：e4兵'))
  })

  it('passes when the threat, tolerated count and confirmation are valid', () => {
    const onPass = vi.fn()
    render(<PreMoveCheck threat={threat} hangingPieces={hangingPieces} onPass={onPass} onFail={() => undefined} />)
    fireEvent.click(screen.getByLabelText('吃我某个子'))
    fireEvent.change(screen.getByLabelText('无保护子数量'), { target: { value: '2' } })
    fireEvent.click(screen.getByLabelText('我已检查'))
    fireEvent.click(screen.getByText('确认落子'))
    expect(onPass).toHaveBeenCalledTimes(1)
  })
})
