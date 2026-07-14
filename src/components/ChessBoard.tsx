import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chessboard } from 'react-chessboard'
import type { Move, Square } from 'chess.js'
import { createChess } from '../lib/engine'
import { analyzeThreats, findHangingPieces, type PieceSafetyInfo, type ThreatAnalysis } from '../lib/safetyCheck'
import { PreMoveCheck } from './PreMoveCheck'

type PromotionPiece = 'q' | 'r' | 'b' | 'n'
type InteractiveMode = boolean | 'free' | 'check-required' | 'post-check'

interface PreMoveCheckData {
  threat: ThreatAnalysis
  hangingPieces: PieceSafetyInfo[]
}

interface ChessBoardProps {
  fen: string
  playerColor?: 'white' | 'black'
  interactive?: InteractiveMode
  showLegalMoves?: boolean
  onMove: (from: string, to: string, promotion?: PromotionPiece) => boolean
  getPreMoveCheck?: (from: string, to: string, promotion?: PromotionPiece) => PreMoveCheckData | null
  onPreMoveCheckFail?: (reason: string) => void
  lastMove?: { from: string; to: string } | null
  boardWidth?: number
  squareStyles?: Record<string, CSSProperties>
}

const promotionLabels: Array<{ piece: PromotionPiece; label: string }> = [
  { piece: 'q', label: '后' },
  { piece: 'r', label: '车' },
  { piece: 'n', label: '马' },
  { piece: 'b', label: '象' },
]

function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value)
}

function toPlayerTurn(color: 'white' | 'black') {
  return color === 'white' ? 'w' : 'b'
}

export function ChessBoard({
  fen,
  playerColor = 'white',
  interactive = true,
  showLegalMoves = true,
  onMove,
  getPreMoveCheck,
  onPreMoveCheckFail,
  lastMove = null,
  boardWidth = 400,
  squareStyles: externalSquareStyles,
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null)
  const [errorSquare, setErrorSquare] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null)
  const [pendingCheck, setPendingCheck] = useState<{
    from: Square
    to: Square
    promotion?: PromotionPiece
    data: PreMoveCheckData
  } | null>(null)

  const chess = useMemo(() => createChess(fen), [fen])
  const interactiveEnabled = interactive !== false
  const requiresCheck = interactive === 'check-required'
  const legalMoves = useMemo(() => {
    if (!selectedSquare) {
      return [] as Move[]
    }
    return chess.moves({ square: selectedSquare, verbose: true })
  }, [chess, selectedSquare])

  function flashError(square: string, nextMessage: string) {
    setErrorSquare(square)
    setMessage(nextMessage)
    window.setTimeout(() => setErrorSquare(null), 500)
  }

  function clearSelection() {
    setSelectedSquare(null)
    setPendingPromotion(null)
  }

  function canSelect(square: Square) {
    const piece = chess.get(square)
    return Boolean(piece && piece.color === chess.turn() && piece.color === toPlayerTurn(playerColor))
  }

  function needsPromotion(move: Move) {
    return move.piece === 'p' && (move.to.endsWith('8') || move.to.endsWith('1'))
  }

  function attemptMove(from: Square, to: Square, promotion?: PromotionPiece) {
    if (requiresCheck) {
      const data = getPreMoveCheck
        ? getPreMoveCheck(from, to, promotion)
        : {
            threat: analyzeThreats(chess, lastMove),
            hangingPieces: findHangingPieces(chess, chess.turn()),
          }
      if (data) {
        setPendingCheck({ from, to, promotion, data })
        return
      }
    }

    const ok = onMove(from, to, promotion)
    if (!ok) {
      flashError(to, '送子给对方吃了')
      return
    }
    setMessage('')
    clearSelection()
  }

  function handleSquareClick(squareName: string) {
    if (!interactiveEnabled || pendingCheck || !isSquare(squareName)) {
      return
    }

    const square = squareName
    const piece = chess.get(square)

    if (!selectedSquare) {
      if (canSelect(square)) {
        setSelectedSquare(square)
        setMessage('')
      }
      return
    }

    if (square === selectedSquare) {
      clearSelection()
      return
    }

    if (canSelect(square)) {
      setSelectedSquare(square)
      setMessage('')
      return
    }

    const move = legalMoves.find((item) => item.to === square)
    if (!move) {
      if (!piece) {
        clearSelection()
        return
      }
      flashError(square, '不在合法目标')
      return
    }

    if (needsPromotion(move)) {
      setPendingPromotion({ from: selectedSquare, to: square })
      return
    }

    attemptMove(selectedSquare, square)
  }

  const squareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {}

    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: 'rgba(255, 214, 102, 0.5)' }
      styles[lastMove.to] = { backgroundColor: 'rgba(255, 214, 102, 0.5)' }
    }

    if (selectedSquare) {
      styles[selectedSquare] = {
        ...styles[selectedSquare],
        backgroundColor: 'rgba(59, 130, 246, 0.35)',
      }
    }

    if (showLegalMoves) {
      for (const move of legalMoves) {
        styles[move.to] = {
          ...styles[move.to],
          backgroundColor: 'rgba(34, 197, 94, 0.42)',
        }
      }
    }

    const activeExternalStyles = {
      ...externalSquareStyles,
      ...(pendingCheck
        ? Object.fromEntries(
            pendingCheck.data.hangingPieces.map((item) => [
              item.square,
              {
                ...externalSquareStyles?.[item.square],
                boxShadow: 'inset 0 0 0 4px rgba(220, 38, 38, 0.9)',
                borderRadius: '50%',
              },
            ]),
          )
        : {}),
    }

    for (const [square, style] of Object.entries(activeExternalStyles)) {
      styles[square] = {
        ...styles[square],
        ...style,
      }
    }

    if (errorSquare) {
      styles[errorSquare] = {
        ...styles[errorSquare],
        backgroundColor: 'rgba(239, 68, 68, 0.75)',
      }
    }

    return styles
  }, [errorSquare, externalSquareStyles, lastMove, legalMoves, pendingCheck, selectedSquare, showLegalMoves])

  function passPendingCheck() {
    if (!pendingCheck) {
      return
    }
    const { from, to, promotion } = pendingCheck
    setPendingCheck(null)
    const ok = onMove(from, to, promotion)
    if (!ok) {
      flashError(to, '送子给对方吃了')
      return
    }
    setMessage('')
    clearSelection()
  }

  function failPendingCheck(reason: string) {
    onPreMoveCheckFail?.(reason)
    setMessage(reason)
    setPendingCheck(null)
    clearSelection()
  }

  return (
    <div className="chess-board-shell">
      <Chessboard
        options={{
          position: fen,
          allowDragging: false,
          boardOrientation: playerColor,
          onSquareClick: ({ square }) => handleSquareClick(square),
          squareStyles,
          boardStyle: { width: '100%', maxWidth: `${boardWidth}px` },
        }}
      />
      {pendingPromotion && (
        <div className="promotion-picker" role="dialog" aria-label="选择升变棋子">
          {promotionLabels.map((item) => (
            <button
              key={item.piece}
              type="button"
              className="ghost small"
              onClick={() => attemptMove(pendingPromotion.from, pendingPromotion.to, item.piece)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
      {pendingCheck && (
        <PreMoveCheck
          threat={pendingCheck.data.threat}
          hangingPieces={pendingCheck.data.hangingPieces}
          onPass={passPendingCheck}
          onFail={failPendingCheck}
        />
      )}
      {message && <p className="move-error">{message}</p>}
    </div>
  )
}
