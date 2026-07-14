import { useCallback, useEffect, useState } from 'react'

export function useCountdown(initialSeconds: number | null, onTimeout?: () => void) {
  const [remaining, setRemaining] = useState(initialSeconds ?? 0)
  const [running, setRunning] = useState(Boolean(initialSeconds && initialSeconds > 0))

  useEffect(() => {
    setRemaining(initialSeconds ?? 0)
    setRunning(Boolean(initialSeconds && initialSeconds > 0))
  }, [initialSeconds])

  useEffect(() => {
    if (!running || initialSeconds === null) {
      return
    }

    const timer = window.setInterval(() => {
      setRemaining((value) => {
        if (value <= 1) {
          window.clearInterval(timer)
          setRunning(false)
          onTimeout?.()
          return 0
        }
        return value - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [initialSeconds, onTimeout, running])

  const start = useCallback(() => {
    if (initialSeconds !== null) {
      setRunning(true)
    }
  }, [initialSeconds])

  const pause = useCallback(() => setRunning(false), [])

  const reset = useCallback(
    (nextSeconds = initialSeconds ?? 0) => {
      setRemaining(nextSeconds)
      setRunning(Boolean(nextSeconds > 0))
    },
    [initialSeconds],
  )

  return { remaining, running, start, pause, reset }
}
