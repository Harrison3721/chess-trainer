import { useEffect, useMemo, useState } from 'react'
import { analyzePlayerMove, createChess } from '../lib/engine'
import { serializePassPlay, swapOrientation, type PassPlayMove, type PlayerColor } from '../lib/passPlay'
import type { GameAudit, PlayTestResult } from '../types'
import { ChessBoard } from './ChessBoard'

type Minutes = 5 | 10 | 15 | null

interface PassAndPlayProps {
  initialFen?: string
  onReviewSaved?: (result: PlayTestResult, pgn: string) => void
}

const savedGamesKey = 'chess-coach-passplay-games'
const draftKey = 'chess-coach-passplay-draft'

function sideLabel(side: PlayerColor) {
  return side === 'white' ? '白方' : '黑方'
}

function formatClock(seconds: number | null) {
  if (seconds === null) {
    return '无限制'
  }
  const min = Math.floor(seconds / 60)
  const sec = seconds % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

function outcomeText(chess: ReturnType<typeof createChess>) {
  if (chess.isCheckmate()) {
    return `${chess.turn() === 'w' ? '黑方' : '白方'} 将死获胜`
  }
  if (chess.isStalemate()) {
    return '逼和'
  }
  if (chess.isDraw()) {
    return '和棋'
  }
  return '对局结束'
}

export function PassAndPlay({ initialFen = 'start', onReviewSaved }: PassAndPlayProps) {
  const [started, setStarted] = useState(false)
  const [startingSide, setStartingSide] = useState<PlayerColor>('white')
  const [timeLimit, setTimeLimit] = useState<Minutes>(null)
  const [fen, setFen] = useState(() => createChess(initialFen).fen())
  const [orientation, setOrientation] = useState<PlayerColor>('white')
  const [handoff, setHandoff] = useState(false)
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null)
  const [moves, setMoves] = useState<PassPlayMove[]>([])
  const [audits, setAudits] = useState<GameAudit[]>([])
  const [savedPgn, setSavedPgn] = useState('')
  const [whiteClock, setWhiteClock] = useState<number | null>(null)
  const [blackClock, setBlackClock] = useState<number | null>(null)

  const chess = useMemo(() => createChess(fen), [fen])
  const activeSide: PlayerColor = chess.turn() === 'w' ? 'white' : 'black'
  const gameOver = chess.isGameOver() || whiteClock === 0 || blackClock === 0

  useEffect(() => {
    if (!started || gameOver || handoff || timeLimit === null) {
      return
    }
    const timer = window.setInterval(() => {
      if (activeSide === 'white') {
        setWhiteClock((value) => (value === null ? null : Math.max(0, value - 1)))
      } else {
        setBlackClock((value) => (value === null ? null : Math.max(0, value - 1)))
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [activeSide, gameOver, handoff, started, timeLimit])

  useEffect(() => {
    localStorage.setItem(draftKey, JSON.stringify({ fen, moves, savedAt: new Date().toISOString() }))
  }, [fen, moves])

  function startGame() {
    const initialSeconds = timeLimit === null ? null : timeLimit * 60
    const nextFen = createChess(initialFen).fen()
    setStarted(true)
    setFen(nextFen)
    setOrientation(startingSide)
    setHandoff(startingSide !== 'white')
    setLastMove(null)
    setMoves([])
    setAudits([])
    setSavedPgn('')
    setWhiteClock(initialSeconds)
    setBlackClock(initialSeconds)
  }

  function handleMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const before = createChess(fen)
    const candidate = before.move({ from, to, promotion: promotion ?? 'q' })
    if (!candidate) {
      return false
    }

    const auditChess = createChess(fen)
    const audit = analyzePlayerMove(auditChess, candidate.san, 1, 'solid', 6000)
    setFen(before.fen())
    setLastMove({ from, to })
    setMoves((items) => [
      ...items,
      { san: candidate.san, fen: before.fen(), from, to, color: candidate.color === 'w' ? 'white' : 'black' },
    ])
    if (audit) {
      setAudits((items) => [...items, audit])
    }
    setHandoff(!before.isGameOver())
    return true
  }

  function continueTurn() {
    setOrientation(swapOrientation(orientation))
    setHandoff(false)
  }

  function saveGame() {
    const pgn = serializePassPlay(moves)
    const existing = JSON.parse(localStorage.getItem(savedGamesKey) ?? '[]') as string[]
    localStorage.setItem(savedGamesKey, JSON.stringify([...existing, pgn]))
    setSavedPgn(pgn)
    const result: PlayTestResult = {
      presetId: 'pass-and-play',
      outcome: chess.isCheckmate() ? (chess.turn() === 'w' ? 'loss' : 'win') : 'draw',
      elapsedSec: 1,
      audits,
    }
    onReviewSaved?.(result, pgn)
  }

  function resetGame() {
    setStarted(false)
    setFen(createChess(initialFen).fen())
    setOrientation('white')
    setHandoff(false)
    setMoves([])
    setAudits([])
    setSavedPgn('')
    setWhiteClock(null)
    setBlackClock(null)
  }

  if (!started) {
    return (
      <div className="pass-play">
        <div className="scenario-pills" aria-label="先手选择">
          {(['white', 'black'] as const).map((side) => (
            <button
              key={side}
              type="button"
              className={startingSide === side ? 'pill active' : 'pill'}
              onClick={() => setStartingSide(side)}
            >
              {sideLabel(side)}先看棋盘
            </button>
          ))}
        </div>
        <div className="scenario-pills" aria-label="倒计时">
          {[
            ['无限制', null],
            ['5 分钟', 5],
            ['10 分钟', 10],
            ['15 分钟', 15],
          ].map(([label, value]) => (
            <button
              key={label}
              type="button"
              className={timeLimit === value ? 'pill active' : 'pill'}
              onClick={() => setTimeLimit(value as Minutes)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="primary" onClick={startGame}>
          开始本地双人
        </button>
      </div>
    )
  }

  return (
    <div className="pass-play">
      <div className="stats-row">
        <div className="stat-card">
          <span>玩家A 白方</span>
          <strong>{formatClock(whiteClock)}</strong>
        </div>
        <div className="stat-card">
          <span>玩家B 黑方</span>
          <strong>{formatClock(blackClock)}</strong>
        </div>
        <div className="stat-card">
          <span>当前回合</span>
          <strong>{sideLabel(activeSide)}</strong>
        </div>
      </div>

      <div className={handoff ? 'board-flip-wrap covered' : 'board-flip-wrap'} data-orientation={orientation}>
        <ChessBoard
          fen={fen}
          playerColor={orientation}
          interactive={!handoff && !gameOver}
          onMove={handleMove}
          lastMove={lastMove}
          boardWidth={400}
        />
        {handoff && (
          <div className="handoff-cover">
            <strong>已轮到{sideLabel(activeSide)}，点击继续</strong>
            <button type="button" className="primary" onClick={continueTurn}>
              继续
            </button>
          </div>
        )}
      </div>

      {gameOver && (
        <div className="coach-box">
          <strong>{whiteClock === 0 ? '白方超时，黑方获胜' : blackClock === 0 ? '黑方超时，白方获胜' : outcomeText(chess)}</strong>
          <div className="inline-actions">
            <button type="button" className="primary" onClick={saveGame}>
              保存对局
            </button>
            <button type="button" className="ghost" onClick={resetGame}>
              再下一盘
            </button>
          </div>
          {savedPgn && <textarea readOnly className="pgn-box" value={savedPgn} aria-label="完整 PGN" />}
        </div>
      )}
    </div>
  )
}
