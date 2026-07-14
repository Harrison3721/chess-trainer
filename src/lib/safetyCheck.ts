import { Chess, SQUARES, type Color, type Move, type Square } from 'chess.js'

export type ThreatKind = 'check' | 'capture' | 'tactic' | 'none'

export interface ThreatAnalysis {
  kind: ThreatKind
  label: string
  explanation: string
  moves: string[]
}

export interface PieceSafetyInfo {
  square: Square
  color: Color
  piece: string
  attackers: Square[]
  defenders: Square[]
}

const threatLabels: Record<ThreatKind, string> = {
  check: '将军',
  capture: '吃我某个子',
  tactic: '制造战术威胁',
  none: '对方没什么威胁',
}

function opponentOf(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function withTurn(chess: Chess, color: Color) {
  const parts = chess.fen().split(' ')
  parts[1] = color
  return new Chess(parts.join(' '))
}

function describePiece(piece: string) {
  return ({ p: '兵', n: '马', b: '象', r: '车', q: '后', k: '王' } as Record<string, string>)[piece] ?? piece
}

export function analyzeThreats(chess: Chess, lastMove?: { from: string; to: string } | Move | null): ThreatAnalysis {
  const player = chess.turn()
  const opponent = opponentOf(player)
  const opponentBoard = withTurn(chess, opponent)
  const moves = opponentBoard.moves({ verbose: true })

  if (chess.inCheck()) {
    return {
      kind: 'check',
      label: threatLabels.check,
      explanation: '对方上一手已经形成将军，当前必须先解除王的危险。',
      moves: moves.filter((move) => move.san.includes('+') || move.san.includes('#')).map((move) => move.san),
    }
  }

  const captures = moves.filter((move) => Boolean(move.captured))
  if (captures.length > 0) {
    return {
      kind: 'capture',
      label: threatLabels.capture,
      explanation: `对方现在至少可以吃子，例如 ${captures.slice(0, 3).map((move) => move.san).join('、')}。`,
      moves: captures.map((move) => move.san),
    }
  }

  const tacticalMoves = moves.filter((move) => {
    opponentBoard.move(move)
    const replyCaptures = opponentBoard.moves({ verbose: true }).filter((reply) => Boolean(reply.captured))
    opponentBoard.undo()
    return move.san.includes('+') || replyCaptures.length >= 2
  })

  if (tacticalMoves.length > 0 || lastMove) {
    return {
      kind: 'tactic',
      label: threatLabels.tactic,
      explanation: tacticalMoves.length
        ? `对方有后续战术苗头，例如 ${tacticalMoves.slice(0, 3).map((move) => move.san).join('、')}。`
        : '对方上一手改变了局面，至少要检查将军、吃子和双重威胁。',
      moves: tacticalMoves.map((move) => move.san),
    }
  }

  return {
    kind: 'none',
    label: threatLabels.none,
    explanation: '没有发现直接将军、吃子或清晰的战术威胁。',
    moves: [],
  }
}

export function findDefendedPieces(chess: Chess, color?: Color): PieceSafetyInfo[] {
  const result: PieceSafetyInfo[] = []
  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (!piece || piece.type === 'k' || (color && piece.color !== color)) {
      continue
    }
    const defenders = chess.attackers(square, piece.color)
    if (defenders.length > 0) {
      result.push({
        square,
        color: piece.color,
        piece: describePiece(piece.type),
        attackers: chess.attackers(square, opponentOf(piece.color)),
        defenders,
      })
    }
  }
  return result
}

export function findHangingPieces(chess: Chess, color?: Color): PieceSafetyInfo[] {
  const result: PieceSafetyInfo[] = []
  for (const square of SQUARES) {
    const piece = chess.get(square)
    if (!piece || piece.type === 'k' || (color && piece.color !== color)) {
      continue
    }
    const attackers = chess.attackers(square, opponentOf(piece.color))
    const defenders = chess.attackers(square, piece.color)
    if (attackers.length > 0 && defenders.length === 0) {
      result.push({
        square,
        color: piece.color,
        piece: describePiece(piece.type),
        attackers,
        defenders,
      })
    }
  }
  return result
}

export function threatLabel(kind: ThreatKind) {
  return threatLabels[kind]
}
