import { useMemo, useState } from 'react'
import { tacticPuzzles } from '../data/course'
import { createChess, evaluateBoard } from '../lib/engine'
import { findFirstBlunder } from '../lib/retryCritical'
import { analyzeThreats } from '../lib/safetyCheck'
import type { GameAudit, RetryStats } from '../types'
import { ChessBoard } from './ChessBoard'

interface RetryCriticalMomentProps {
  audits: GameAudit[]
  onComplete?: (stats: RetryStats) => void
}

function blunderKey(audit: GameAudit) {
  return `${audit.moveNumber}-${audit.beforeFen}-${audit.san}`
}

function similarPuzzleIds(audit: GameAudit) {
  return tacticPuzzles
    .filter((puzzle) => puzzle.metricFocus === audit.issueType && Math.abs(puzzle.difficulty - 2) <= 1)
    .slice(0, 3)
    .map((puzzle) => puzzle.id)
}

export function RetryCriticalMoment({ audits, onComplete }: RetryCriticalMomentProps) {
  const blunder = useMemo(() => findFirstBlunder(audits), [audits])
  const [fen, setFen] = useState(() => blunder?.beforeFen ?? createChess('start').fen())
  const [message, setMessage] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [stats, setStats] = useState<RetryStats | null>(null)

  if (!blunder) {
    return <p className="muted">最近复盘里没有严重失误，暂时不需要重挑关键局面。</p>
  }

  const critical = blunder
  const threat = analyzeThreats(createChess(critical.beforeFen), null)
  const similarIds = similarPuzzleIds(critical)

  function complete(passedOn: RetryStats['passedOn']) {
    const nextStats = {
      blunderKey: blunderKey(critical),
      passedOn,
      similarPuzzleIds: similarIds,
    }
    setStats(nextStats)
    onComplete?.(nextStats)
  }

  function handleRetryMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const chess = createChess(critical.beforeFen)
    const move = chess.move({ from, to, promotion: promotion ?? 'q' })
    if (!move) {
      setMessage('走错了：不在合法目标。')
      return false
    }

    const nextAttempts = attempts + 1
    setAttempts(nextAttempts)
    setFen(chess.fen())

    if (move.san === critical.bestMove) {
      setMessage(`正确，这步就应该是 ${critical.bestMove}。`)
      complete(nextAttempts === 1 ? 'first' : 'retry')
      return true
    }

    if (move.san === critical.san) {
      setMessage(`还是同样的失误：${critical.san}。重新看威胁：${threat.label}。`)
      window.setTimeout(() => setFen(critical.beforeFen), 80)
      return true
    }

    const originalScore = critical.playedScore
    const retryScore = evaluateBoard(chess, move.color)
    const better = retryScore > originalScore
    setMessage(`这步 ${move.san} 比原着法${better ? '好' : '差'}，评分差约 ${Math.round(retryScore - originalScore)}。`)
    return true
  }

  function resetMoment() {
    setFen(critical.beforeFen)
    setMessage('')
  }

  return (
    <div className="retry-critical">
      <div className="split-layout">
        <section className="panel">
          <h3>重新挑战关键局面</h3>
          <p>
            这里是关键局面，你刚才走了 {critical.san}，对方威胁 {threat.label}，请重新选择。
          </p>
          <div className="board-wrap">
            <ChessBoard
              fen={fen}
              playerColor={createChess(critical.beforeFen).turn() === 'w' ? 'white' : 'black'}
              interactive={!stats}
              onMove={handleRetryMove}
              boardWidth={360}
            />
          </div>
          {message && <p className="hint">{message}</p>}
          {!stats && message && !message.startsWith('正确') && (
            <div className="inline-actions">
              <button type="button" className="ghost" onClick={() => complete('gave-up')}>
                通过
              </button>
              <button type="button" className="ghost" onClick={resetMoment}>
                再来一次
              </button>
            </div>
          )}
        </section>

        <section className="panel">
          <h3>相似战术题</h3>
          <p className="muted">通过后再过 3 道相似的战术题。</p>
          <ul>
            {similarIds.map((id) => {
              const puzzle = tacticPuzzles.find((item) => item.id === id)
              return <li key={id}>{puzzle ? `${puzzle.title} · ${puzzle.category}` : id}</li>
            })}
          </ul>
          {stats && <p className="hint">流程完成：{stats.passedOn}。</p>}
        </section>
      </div>
    </div>
  )
}
