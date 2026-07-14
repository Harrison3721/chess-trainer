import { useEffect, useMemo, useState } from 'react'
import { Download, StepBack, StepForward } from 'lucide-react'
import { ChessBoard } from './ChessBoard'
import { analyzePlayerMove, createChess, evaluateBoard } from '../lib/engine'
import { parsePgn, serializePgn, type PgnResult } from '../lib/pgn'
import type { GameAudit, SanMove } from '../types'

const samplePgn = `1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 {This is the Ruy Lopez} 4. Ba4 Nf6 1-0`

interface AnalysisRow {
  move: SanMove
  score: number
  audit: GameAudit
}

function buildAnalysis(moves: SanMove[]) {
  const chess = createChess('start')
  const rows: AnalysisRow[] = []

  for (const move of moves.slice(0, 100)) {
    const audit = analyzePlayerMove(chess, move.san, 1, 'solid', 6_000)
    if (audit) {
      rows.push({
        move,
        score: evaluateBoard(chess, move.color),
        audit,
      })
    }
  }

  return rows
}

function scoreToPercent(score: number) {
  return Math.max(5, Math.min(95, 50 - score / 40))
}

export function PgnReviewer({ initialPgn = samplePgn }: { initialPgn?: string }) {
  const [input, setInput] = useState(initialPgn)
  const [moves, setMoves] = useState<SanMove[]>([])
  const [headers, setHeaders] = useState<Record<string, string>>({})
  const [result, setResult] = useState<PgnResult>('*')
  const [ply, setPly] = useState(0)
  const [message, setMessage] = useState('粘贴 PGN 后点击解析。')
  const [exported, setExported] = useState('')

  const analysis = useMemo(() => buildAnalysis(moves), [moves])
  const currentFen = ply === 0 ? createChess('start').fen() : moves[ply - 1]?.afterFen ?? createChess('start').fen()

  useEffect(() => {
    setInput(initialPgn)
    setMoves([])
    setPly(0)
    setMessage('粘贴 PGN 后点击解析。')
  }, [initialPgn])

  function handleParse() {
    try {
      const parsed = parsePgn(input)
      setMoves(parsed.moves)
      setHeaders(parsed.headers)
      setResult(parsed.result)
      setPly(0)
      setExported('')
      setMessage(`已解析 ${parsed.moves.length} 个半回合。`)
    } catch (error) {
      setMessage(error instanceof Error ? `PGN 无法解析：${error.message}` : 'PGN 无法解析。')
    }
  }

  function handleExport() {
    const pgn = serializePgn(moves, headers, result)
    setExported(pgn)
    setMessage('已导出标准 PGN。')
  }

  return (
    <div className="pgn-reviewer">
      <div className="split-layout">
        <section className="panel">
          <h3>导入 PGN</h3>
          <textarea
            className="pgn-box"
            aria-label="PGN 输入"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <div className="inline-actions">
            <button type="button" className="primary" onClick={handleParse}>
              解析
            </button>
            <button type="button" className="ghost" onClick={handleExport} disabled={moves.length === 0}>
              <Download size={16} />
              导出 PGN
            </button>
          </div>
          <p className="muted">{message}</p>
          {exported && <textarea readOnly className="pgn-box" aria-label="导出 PGN" value={exported} />}
        </section>

        <section className="panel">
          <h3>棋盘复盘</h3>
          <div className="board-wrap">
            <ChessBoard fen={currentFen} interactive={false} onMove={() => false} boardWidth={360} />
          </div>
          <div className="inline-actions">
            <button type="button" className="ghost" onClick={() => setPly((value) => Math.max(0, value - 1))}>
              <StepBack size={16} />
              上一步
            </button>
            <span className="muted">
              {ply}/{moves.length}
            </span>
            <button type="button" className="ghost" onClick={() => setPly((value) => Math.min(moves.length, value + 1))}>
              <StepForward size={16} />
              下一步
            </button>
          </div>
        </section>
      </div>

      {moves.length > 0 && (
        <section className="panel">
          <h3>走子列表与评分</h3>
          <div className="score-chart" aria-label="引擎评分曲线">
            {analysis.map((row) => (
              <button
                key={row.move.ply}
                type="button"
                className={`score-dot ${row.audit.issue}`}
                style={{ top: `${scoreToPercent(row.score)}%` }}
                aria-label={`跳到第 ${row.move.ply} 半回合`}
                onClick={() => setPly(row.move.ply)}
              />
            ))}
          </div>
          <div className="move-list">
            {analysis.map((row) => (
              <button
                key={`${row.move.ply}-${row.move.san}`}
                type="button"
                className={ply === row.move.ply ? 'move-row active' : 'move-row'}
                onClick={() => setPly(row.move.ply)}
              >
                <span>{row.move.moveNumber}{row.move.color === 'w' ? '.' : '...'}</span>
                <strong>{row.move.san}</strong>
                <em>{row.audit.issue}</em>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
