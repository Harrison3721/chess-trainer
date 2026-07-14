import type { EndgameAttempt, EndgameScenario } from '../types'
import { createChess } from './engine'

export type EndgameResultSummary = {
  completed: number
  wins: number
  holds: number
  forcedDraws: number
  mistakes: number
  completionRate: number
}

export type EndgameCompletionReason = NonNullable<EndgameAttempt['completionReason']>

export function toTurn(color: 'white' | 'black') {
  return color === 'white' ? 'w' : 'b'
}

export function goalForScenario(scenario: EndgameScenario): 'win' | 'draw' {
  return scenario.goal.includes('守和') || scenario.goal.includes('逼和') ? 'draw' : 'win'
}

export function terminalReason(
  chess: ReturnType<typeof createChess>,
  movesUsed: number,
  moveBudget: number,
): EndgameCompletionReason | null {
  if (chess.isCheckmate()) {
    return 'checkmate'
  }
  if (chess.isStalemate()) {
    return 'stalemate'
  }
  if (chess.isInsufficientMaterial()) {
    return 'insufficientMaterial'
  }
  if (chess.isThreefoldRepetition()) {
    return 'threefoldRepetition'
  }
  if (chess.isDraw()) {
    return 'draw'
  }
  if (movesUsed >= moveBudget) {
    return 'moveBudget'
  }
  return null
}

function outcomeFromPosition(
  chess: ReturnType<typeof createChess>,
  playerColor: 'white' | 'black',
  reason: EndgameCompletionReason,
): EndgameAttempt['outcome'] {
  if (reason === 'checkmate') {
    return chess.turn() === toTurn(playerColor) ? 'loss' : 'win'
  }
  if (reason === 'moveBudget') {
    return 'draw'
  }
  return 'draw'
}

export function buildEndgameAttempt(params: {
  scenario: EndgameScenario
  chess: ReturnType<typeof createChess>
  startedAt: number
  movesUsed: number
  reason: EndgameCompletionReason
}): EndgameAttempt {
  const goal = goalForScenario(params.scenario)
  const outcome = outcomeFromPosition(params.chess, params.scenario.playerColor, params.reason)
  const forcedDraw = outcome === 'draw' && goal === 'draw'
  return {
    scenarioId: params.scenario.id,
    outcome,
    elapsedSec: Math.max(1, Math.round((Date.now() - params.startedAt) / 1000)),
    movesUsed: params.movesUsed,
    playerColor: params.scenario.playerColor,
    goal,
    completionReason: params.reason,
    forcedDraw,
    fromWinningToDraw: goal === 'win' && outcome === 'draw',
  }
}

export function summarizeEndgameRun(attempts: EndgameAttempt[]): EndgameResultSummary {
  const completed = attempts.length
  const wins = attempts.filter((attempt) => attempt.outcome === 'win').length
  const holds = attempts.filter((attempt) => attempt.goal === 'draw' && attempt.outcome === 'draw').length
  const forcedDraws = attempts.filter((attempt) => attempt.forcedDraw).length
  const mistakes = attempts.filter((attempt) => attempt.outcome === 'loss' || attempt.fromWinningToDraw).length
  return {
    completed,
    wins,
    holds,
    forcedDraws,
    mistakes,
    completionRate: completed === 0 ? 0 : Math.round(((wins + holds + forcedDraws) / completed) * 100),
  }
}
