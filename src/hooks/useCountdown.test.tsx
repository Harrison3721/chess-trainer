import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useCountdown } from './useCountdown'

afterEach(() => {
  vi.useRealTimers()
})

describe('useCountdown', () => {
  it('counts down and calls timeout once', () => {
    vi.useFakeTimers()
    const onTimeout = vi.fn()
    const { result } = renderHook(() => useCountdown(2, onTimeout))
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.remaining).toBe(1)
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.remaining).toBe(0)
    expect(onTimeout).toHaveBeenCalledTimes(1)
  })

  it('supports pause, start and reset', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useCountdown(3))
    act(() => result.current.pause())
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.remaining).toBe(3)
    act(() => result.current.start())
    act(() => vi.advanceTimersByTime(1000))
    expect(result.current.remaining).toBe(2)
    act(() => result.current.reset(5))
    expect(result.current.remaining).toBe(5)
  })
})
