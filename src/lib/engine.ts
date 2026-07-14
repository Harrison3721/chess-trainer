import { Chess, SQUARES, type Move, type Square } from 'chess.js'
import type { GameAudit, PlayPreset } from '../types'

type Style = PlayPreset['style']

const pieceValues: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
}

const centerSquares = new Set(['d4', 'd5', 'e4', 'e5'])

export function createChess(fen: string) {
  return new Chess(fen === 'start' ? undefined : fen)
}

function pieceSquareBonus(square: Square) {
  return centerSquares.has(square) ? 12 : 0
}

function squareDistance(a: Square, b: Square) {
  return Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])))
}

function edgePressure(square: Square) {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0)
  const rank = Number(square[1]) - 1
  return Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5))
}

function locateKing(chess: Chess, color: 'w' | 'b') {
  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (piece?.type === 'k' && piece.color === color) {
      return square
    }
  }
  return null
}

function styleBonus(move: Move, style: Style) {
  let bonus = 0
  if (move.captured) {
    bonus += 20
  }
  if (move.san.includes('+')) {
    bonus += style === 'aggressive' ? 28 : 10
  }
  if (move.piece === 'k' && (move.flags.includes('k') || move.flags.includes('q'))) {
    bonus += 22
  }
  if (style === 'defensive' && move.piece !== 'q' && !move.captured) {
    bonus += 4
  }
  if (style === 'endgame' && (move.piece === 'k' || move.piece === 'p')) {
    bonus += 16
  }
  return bonus
}

export function evaluateBoard(chess: Chess, perspective: 'w' | 'b') {
  if (chess.isCheckmate()) {
    return chess.turn() === perspective ? -100_000 : 100_000
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) {
    return 0
  }

  let white = 0
  let black = 0
  let whiteMajorPieces = 0
  let blackMajorPieces = 0
  let pawns = 0

  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (!piece) {
      continue
    }

    const value = pieceValues[piece.type] + pieceSquareBonus(square)
    if (piece.color === 'w') {
      white += value
      whiteMajorPieces += piece.type === 'q' || piece.type === 'r' ? 1 : 0
    } else {
      black += value
      blackMajorPieces += piece.type === 'q' || piece.type === 'r' ? 1 : 0
    }
    pawns += piece.type === 'p' ? 1 : 0
  }

  const mobility = chess.moves().length * 2
  let score = white - black + (chess.turn() === 'w' ? mobility : -mobility)

  const materialLead = perspective === 'w' ? white - black : black - white
  const hasMajorMateMaterial = perspective === 'w' ? whiteMajorPieces > 0 : blackMajorPieces > 0
  if (materialLead >= 450 && hasMajorMateMaterial && pawns <= 2) {
    const attackerKing = locateKing(chess, perspective)
    const defender = perspective === 'w' ? 'b' : 'w'
    const defenderKing = locateKing(chess, defender)
    if (attackerKing && defenderKing) {
      const pressure =
        edgePressure(defenderKing) * 42 +
        (7 - squareDistance(attackerKing, defenderKing)) * 18 -
        (chess.turn() === defender ? chess.moves().length : 0) * 10
      score += perspective === 'w' ? pressure : -pressure
    }
  }

  return perspective === 'w' ? score : -score
}

function orderedMoves(chess: Chess, style: Style) {
  return chess
    .moves({ verbose: true })
    .map((move) => ({
      move,
      priority: styleBonus(move, style) + (move.captured ? pieceValues[move.captured] : 0),
    }))
    .sort((a, b) => b.priority - a.priority)
}

function endgameMoveBonus(chess: Chess, perspective: 'w' | 'b', move: Move) {
  const defender = perspective === 'w' ? 'b' : 'w'
  const attackerKing = locateKing(chess, perspective)
  const defenderKing = locateKing(chess, defender)
  if (!attackerKing || !defenderKing) {
    return 0
  }

  let ownMaterial = 0
  let opponentMaterial = 0
  let ownMajorPieces = 0
  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (!piece || piece.type === 'k') {
      continue
    }
    if (piece.color === perspective) {
      ownMaterial += pieceValues[piece.type]
      ownMajorPieces += piece.type === 'q' || piece.type === 'r' ? 1 : 0
    } else {
      opponentMaterial += pieceValues[piece.type]
    }
  }

  if (ownMaterial - opponentMaterial < 450 || ownMajorPieces === 0) {
    return 0
  }

  return (
    edgePressure(defenderKing) * 180 +
    (7 - squareDistance(attackerKing, defenderKing)) * 35 -
    (chess.turn() === defender ? chess.moves().length : 0) * 45 +
    (chess.inCheck() ? 90 : 0) +
    (move.piece === 'q' || move.piece === 'r' ? 25 : 0)
  )
}

function chooseBareKingMajorMateMove(chess: Chess) {
  const perspective = chess.turn()
  const defender = perspective === 'w' ? 'b' : 'w'
  let ownMaterial = 0
  let opponentMaterial = 0
  let ownMajorPieces = 0
  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (!piece || piece.type === 'k') {
      continue
    }
    if (piece.color === perspective) {
      ownMaterial += pieceValues[piece.type]
      ownMajorPieces += piece.type === 'q' || piece.type === 'r' ? 1 : 0
    } else {
      opponentMaterial += pieceValues[piece.type]
    }
  }
  if (opponentMaterial !== 0 || ownMaterial < 500 || ownMajorPieces === 0) {
    return null
  }

  const recentSans = chess.history().slice(-8)
  let bestMove: Move | null = null
  let bestScore = -Infinity
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move)
    const attackerKing = locateKing(chess, perspective)
    const defenderKing = locateKing(chess, defender)
    let score = -Infinity
    if (chess.isCheckmate()) {
      score = 1_000_000
    } else if (!chess.isDraw() && attackerKing && defenderKing) {
      const defenderResponses = chess.moves({ verbose: true })
      const defenderMoves = defenderResponses.length
      const hangsMajorPiece = defenderResponses.some(
        (reply) => reply.to === move.to && (reply.captured === 'q' || reply.captured === 'r'),
      )
      const repeatedSanPenalty = recentSans.filter((san) => san === move.san).length * 520
      score =
        edgePressure(defenderKing) * 260 +
        (7 - squareDistance(attackerKing, defenderKing)) * 55 -
        defenderMoves * 80 +
        (move.piece === 'q' || move.piece === 'r' ? 45 : 0) +
        (chess.inCheck() && defenderMoves <= 2 ? 160 : 0) -
        (chess.inCheck() && defenderMoves > 2 ? 90 : 0) -
        repeatedSanPenalty -
        (hangsMajorPiece ? 1_000_000 : 0)
    }
    chess.undo()
    if (score > bestScore) {
      bestScore = score
      bestMove = move
    }
  }
  return bestMove
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingFor: 'w' | 'b',
  style: Style,
) {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess, maximizingFor)
  }

  const maximizing = chess.turn() === maximizingFor

  if (maximizing) {
    let best = -Infinity
    for (const { move } of orderedMoves(chess, style)) {
      chess.move(move)
      best = Math.max(best, minimax(chess, depth - 1, alpha, beta, maximizingFor, style))
      chess.undo()
      alpha = Math.max(alpha, best)
      if (beta <= alpha) {
        break
      }
    }
    return best
  }

  let best = Infinity
  for (const { move } of orderedMoves(chess, style)) {
    chess.move(move)
    best = Math.min(best, minimax(chess, depth - 1, alpha, beta, maximizingFor, style))
    chess.undo()
    beta = Math.min(beta, best)
    if (beta <= alpha) {
      break
    }
  }
  return best
}

export function chooseEngineMove(chess: Chess, difficulty: 1 | 2 | 3, style: Style) {
  if (style === 'endgame') {
    const bareKingMateMove = chooseBareKingMajorMateMove(chess)
    if (bareKingMateMove) {
      return bareKingMateMove
    }
  }

  const perspective = chess.turn()
  let bestMove: Move | null = null
  let bestScore = -Infinity

  for (const { move } of orderedMoves(chess, style)) {
    chess.move(move)
    const score = minimax(chess, difficulty, -Infinity, Infinity, perspective, style)
    const endgameBonus = style === 'endgame' ? endgameMoveBonus(chess, perspective, move) : 0
    chess.undo()
    const blended = score + styleBonus(move, style) + endgameBonus
    if (blended > bestScore) {
      bestScore = blended
      bestMove = move
    }
  }

  return bestMove ?? null
}

export function analyzePlayerMove(
  chess: Chess,
  san: string,
  difficulty: 1 | 2 | 3,
  style: Style,
  elapsedMs: number,
) {
  const beforeFen = chess.fen()
  const best = chooseEngineMove(chess, difficulty, style)
  const bestScore =
    best === null
      ? evaluateBoard(chess, chess.turn())
      : (() => {
          chess.move(best)
          const score = evaluateBoard(chess, chess.turn() === 'w' ? 'b' : 'w')
          chess.undo()
          return score
        })()

  const played = chess.move(san)
  if (!played) {
    return null
  }

  const playedScore = evaluateBoard(chess, played.color)
  const diff = bestScore - playedScore

  let issue: GameAudit['issue'] = 'ok'
  if (diff > 250) {
    issue = 'blunder'
  } else if (diff > 120) {
    issue = 'mistake'
  } else if (diff > 60) {
    issue = 'inaccuracy'
  }

  let issueType: GameAudit['issueType'] = 'calculationAccuracy'
  let explanation = '这步还能接受。'

  if (played.captured === undefined && played.piece !== 'k' && diff > 120) {
    issueType = 'pieceSafety'
    explanation = '这步没有直接改善安全，且错过了更强的战术或防守资源。'
  } else if (elapsedMs < 4_000 && diff > 80) {
    issueType = 'timeManagement'
    explanation = '下得太快，像是没完成完整的候选着检查。'
  } else if (diff > 80) {
    issueType = 'defense'
    explanation = '没有找到对手最强回应，防守或限制手段不足。'
  }

  return {
    moveNumber: played.color === 'w' ? chess.history().length / 2 + 0.5 : Math.ceil(chess.history().length / 2),
    san: played.san,
    beforeFen,
    afterFen: chess.fen(),
    bestMove: best?.san ?? san,
    playedScore,
    bestScore,
    issue,
    issueType,
    explanation,
    elapsedMs,
  } satisfies GameAudit
}

export function tryPlayerMove(chess: Chess, from: string, to: string, promotion = 'q') {
  return chess.move({ from, to, promotion }) ?? null
}
