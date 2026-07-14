import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EndgameAttempt, EndgameScenario } from '../types'
import { ChessBoard } from './ChessBoard'
import { TimerBar } from './TimerBar'
import { chooseEngineMove, createChess } from '../lib/engine'
import { buildEndgameAttempt, terminalReason, toTurn } from '../lib/endgame'
import { useCountdown } from '../hooks/useCountdown'

interface EndgameRunnerProps {
  scenario: EndgameScenario
  onComplete: (attempt: EndgameAttempt) => void
  timeLimitSec?: number | null
}

export function EndgameRunner({ scenario, onComplete, timeLimitSec = null }: EndgameRunnerProps) {
  const [fen, setFen] = useState(() => createChess(scenario.fen).fen())
  const [movesUsed, setMovesUsed] = useState(0)
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null)
  const [message, setMessage] = useState('真下到结束，不能手动标记结果。')
  const [completedAttempt, setCompletedAttempt] = useState<EndgameAttempt | null>(null)
  const startedAt = useRef(Date.now())
  const completionSent = useRef(false)
  const { remaining: countdownRemaining, reset: resetCountdown } = useCountdown(timeLimitSec, () => {
    if (completionSent.current) {
      return
    }
    completionSent.current = true
    const attempt: EndgameAttempt = {
      scenarioId: scenario.id,
      outcome: 'loss',
      elapsedSec: timeLimitSec ?? 0,
      movesUsed,
      playerColor: scenario.playerColor,
      goal: scenario.goal.includes('守和') ? 'draw' : 'win',
      completionReason: 'moveBudget',
      timeout: true,
    }
    setCompletedAttempt(attempt)
    setMessage('超时，本题算错。')
    onComplete(attempt)
  })

  useEffect(() => {
    setFen(createChess(scenario.fen).fen())
    setMovesUsed(0)
    setLastMove(null)
    setCompletedAttempt(null)
    completionSent.current = false
    startedAt.current = Date.now()
    setMessage('真下到结束，不能手动标记结果。')
    resetCountdown(timeLimitSec ?? 0)
  }, [resetCountdown, scenario, timeLimitSec])

  const chess = useMemo(() => createChess(fen), [fen])
  const playerTurn = chess.turn() === toTurn(scenario.playerColor)

  const finishIfNeeded = useCallback((nextChess: ReturnType<typeof createChess>, nextMovesUsed: number) => {
    const reason = terminalReason(nextChess, nextMovesUsed, scenario.moveBudget)
    if (!reason || completionSent.current) {
      return false
    }

    completionSent.current = true
    const attempt = buildEndgameAttempt({
      scenario,
      chess: nextChess,
      startedAt: startedAt.current,
      movesUsed: nextMovesUsed,
      reason,
    })
    setCompletedAttempt(attempt)
    setMessage(
      attempt.outcome === 'win'
        ? '实战完成：你赢下了这个残局。'
        : attempt.outcome === 'draw'
          ? '实战完成：棋局成和。'
          : '实战完成：电脑赢下了这个残局。',
    )
    onComplete(attempt)
    return true
  }, [onComplete, scenario])

  useEffect(() => {
    if (completedAttempt || playerTurn) {
      return
    }

    const timer = window.setTimeout(() => {
      const nextChess = createChess(fen)
      const engineMove = chooseEngineMove(nextChess, 3, 'endgame')
      if (!engineMove) {
        finishIfNeeded(nextChess, movesUsed)
        return
      }

      nextChess.move(engineMove)
      const nextMovesUsed = movesUsed + 1
      setLastMove({ from: engineMove.from, to: engineMove.to })
      setMovesUsed(nextMovesUsed)
      setFen(nextChess.fen())
      finishIfNeeded(nextChess, nextMovesUsed)
    }, 16)

    return () => window.clearTimeout(timer)
  }, [completedAttempt, fen, finishIfNeeded, movesUsed, playerTurn, scenario])

  function handleMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (completedAttempt || !playerTurn) {
      return false
    }

    const nextChess = createChess(fen)
    const move = nextChess.move({ from, to, promotion: promotion ?? 'q' })
    if (!move) {
      setMessage('走错了：不在合法目标。')
      return false
    }

    const nextMovesUsed = movesUsed + 1
    setLastMove({ from, to })
    setMovesUsed(nextMovesUsed)
    setFen(nextChess.fen())
    if (!finishIfNeeded(nextChess, nextMovesUsed)) {
      setMessage('电脑思考中。')
    }
    return true
  }

  return (
    <div className="endgame-runner">
      <div className="board-wrap">
        <TimerBar remaining={countdownRemaining} total={timeLimitSec} />
        <ChessBoard
          fen={fen}
          playerColor={scenario.playerColor}
          interactive={!completedAttempt && playerTurn}
          onMove={handleMove}
          lastMove={lastMove}
          boardWidth={400}
        />
      </div>
      <div className="coach-box">
        <strong>{scenario.title}</strong>
        <p>{message}</p>
        <p className="muted">
          {playerTurn ? '轮到你走。' : '电脑回合。'} 已用 {movesUsed}/{scenario.moveBudget} 步。
        </p>
        {completedAttempt && (
          <p className="muted">
            结果：{completedAttempt.outcome} · 终止原因：{completedAttempt.completionReason}
          </p>
        )}
      </div>
    </div>
  )
}
