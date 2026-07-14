import { useMemo, useState } from 'react'
import { ChessBoard } from './ChessBoard'
import { TimerBar } from './TimerBar'
import { hungPiecePuzzles } from '../data/hungPiecePuzzles'
import { createChess } from '../lib/engine'
import { findHangingPieces } from '../lib/safetyCheck'
import { useCountdown } from '../hooks/useCountdown'

interface HungPieceTrainerProps {
  onAccuracyChange?: (accuracy: number) => void
}

function normalizeSquares(value: string) {
  return new Set((value.match(/[a-h][1-8]/gi) ?? []).map((item) => item.toLowerCase()).sort())
}

function sameSquares(a: Set<string>, b: Set<string>) {
  return a.size === b.size && [...a].every((item) => b.has(item))
}

export function HungPieceTrainer({ onAccuracyChange }: HungPieceTrainerProps) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState('找出双方所有无保护子。')
  const [results, setResults] = useState<boolean[]>([])
  const puzzle = hungPiecePuzzles[index]
  const chess = useMemo(() => createChess(puzzle.fen), [puzzle.fen])
  const hanging = useMemo(() => findHangingPieces(chess), [chess])
  const expected = useMemo(() => new Set(hanging.map((item) => item.square)), [hanging])
  const { remaining, reset } = useCountdown(30, () => submit(true))

  function record(correct: boolean, timedOut = false) {
    const nextResults = [...results, correct]
    setResults(nextResults)
    onAccuracyChange?.(nextResults.filter(Boolean).length / nextResults.length)
    setFeedback(
      correct
        ? '正确，红圈里的无保护子都找到了。'
        : `${timedOut ? '超时。' : '不完整。'}实际是：${[...expected].join('、')}`,
    )
    window.setTimeout(() => {
      setIndex((value) => (value + 1) % hungPiecePuzzles.length)
      setAnswer('')
      reset(30)
    }, 250)
  }

  function submit(timedOut = false) {
    if (timedOut) {
      record(false, true)
      return
    }
    record(sameSquares(normalizeSquares(answer), expected))
  }

  const squareStyles = Object.fromEntries(
    hanging.map((item) => [
      item.square,
      {
        boxShadow: 'inset 0 0 0 4px rgba(220, 38, 38, 0.88)',
        borderRadius: '50%',
      },
    ]),
  )

  return (
    <div className="hung-piece-trainer">
      <div className="inline-actions">
        <TimerBar remaining={remaining} total={30} />
      </div>
      <div className="split-layout">
        <div className="panel-lite">
          <h3>{puzzle.title}</h3>
          <ChessBoard
            fen={puzzle.fen}
            playerColor={chess.turn() === 'w' ? 'white' : 'black'}
            interactive="free"
            onMove={() => false}
            squareStyles={squareStyles}
            boardWidth={360}
          />
        </div>
        <div className="panel-lite">
          <label className="field-row">
            <span>白方/黑方无保护子</span>
            <input
              aria-label="无保护子答案"
              value={answer}
              placeholder="例如：白方 e4, f5；黑方 c6"
              onChange={(event) => setAnswer(event.target.value)}
            />
          </label>
          <button type="button" className="primary" onClick={() => submit()}>
            提交
          </button>
          <p className="move-error">{feedback}</p>
          <p className="muted">
            进度 {index + 1}/{hungPiecePuzzles.length} · 正确率{' '}
            {results.length ? Math.round((results.filter(Boolean).length / results.length) * 100) : 0}%
          </p>
        </div>
      </div>
    </div>
  )
}
