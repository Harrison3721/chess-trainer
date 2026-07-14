import { useMemo, useState } from 'react'
import { ChessBoard } from './ChessBoard'
import { TimerBar } from './TimerBar'
import { chooseEngineMove, createChess } from '../lib/engine'
import {
  childrenOfOpeningNode,
  classifyOpeningMove,
  mainLineForRepertoire,
  openingNodeById,
  openingRepertoires,
  type OpeningMoveClassification,
} from '../data/openings'
import type { OpeningAttempt } from '../types'
import { useCountdown } from '../hooks/useCountdown'

type OpeningMode = OpeningAttempt['mode']

interface OpeningTrainerProps {
  onAttempt?: (attempt: OpeningAttempt) => void
  timeLimitSec?: number | null
}

const modes: Array<{ id: OpeningMode; label: string }> = [
  { id: 'sequence', label: '按顺序记忆' },
  { id: 'quiz', label: '随机抽查' },
  { id: 'variation', label: '软件走对方变化' },
  { id: 'mistakeReview', label: '专门复习错分支' },
  { id: 'playFromEnd', label: '从开局结束位置继续下' },
]

const classificationText: Record<OpeningMoveClassification, string> = {
  badMove: '走法很差：引擎评分下降明显。',
  offBookPlayable: '可以下但偏离个人库。',
  transposesToGoodLine: '走法没问题，进入另一条变化。',
  principledRecovery: '忘记理论但靠原则走得合理。',
}

function makeDistractors(correct: string) {
  return [correct, 'Nf3', 'd4', 'O-O'].filter((item, index, items) => items.indexOf(item) === index).slice(0, 4)
}

export function OpeningTrainer({ onAttempt, timeLimitSec = null }: OpeningTrainerProps) {
  const [repertoireId, setRepertoireId] = useState(openingRepertoires[0].id)
  const [mode, setMode] = useState<OpeningMode>('sequence')
  const [step, setStep] = useState(0)
  const [feedback, setFeedback] = useState('选择模式后开始训练。')
  const [mistakes, setMistakes] = useState<string[]>([])
  const [playFen, setPlayFen] = useState('')

  const repertoire = openingRepertoires.find((item) => item.id === repertoireId) ?? openingRepertoires[0]
  const line = useMemo(() => mainLineForRepertoire(repertoire.id), [repertoire.id])
  const moveNodes = line.slice(1)
  const activeNode = moveNodes[Math.min(step, moveNodes.length - 1)] ?? line[0]
  const parentNode = activeNode?.parentId ? openingNodeById.get(activeNode.parentId) : line[0]
  const quizOptions = activeNode ? makeDistractors(activeNode.moveSan) : []
  const finalNode = moveNodes.at(-1)
  const boardFen = playFen || parentNode?.fen || line[0].fen
  const countdown = useCountdown(timeLimitSec, () => {
    if (!activeNode) {
      return
    }
    onAttempt?.({
      repertoireId: repertoire.id,
      mode,
      nodeId: activeNode.id,
      moveSan: 'timeout',
      correct: false,
      classification: 'badMove',
      elapsedSec: timeLimitSec ?? 0,
      timeout: true,
    })
    setMistakes((items) => [...items, activeNode.id])
    setFeedback(`超时：正确走法 ${activeNode.moveSan}。${activeNode.movePurpose}`)
    setStep((value) => (value + 1) % moveNodes.length)
  })

  function record(correct: boolean, moveSan: string, classification: OpeningMoveClassification) {
    onAttempt?.({
      repertoireId: repertoire.id,
      mode,
      nodeId: activeNode?.id ?? repertoire.rootId,
      moveSan,
      correct,
      classification,
      elapsedSec: timeLimitSec ?? 1,
    })
    countdown.reset(timeLimitSec ?? 0)
  }

  function advanceSequence() {
    if (!activeNode) {
      return
    }
    setFeedback(`${activeNode.moveSan}：${activeNode.movePurpose}`)
    countdown.reset(timeLimitSec ?? 0)
    setStep((value) => Math.min(value + 1, moveNodes.length - 1))
  }

  function answerQuiz(option: string) {
    const correct = option === activeNode.moveSan
    const classification = correct ? 'transposesToGoodLine' : 'offBookPlayable'
    record(correct, option, classification)
    if (!correct) {
      setMistakes((items) => [...items, activeNode.id])
    }
    setFeedback(correct ? `正确：${activeNode.movePurpose}` : `正确走法 ${activeNode.moveSan}。${activeNode.movePurpose}`)
    setStep((value) => (value + 3) % moveNodes.length)
  }

  function handleVariationMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    if (!parentNode || !activeNode) {
      return false
    }
    const chess = createChess(parentNode.fen)
    const move = chess.move({ from, to, promotion: promotion ?? 'q' })
    if (!move) {
      setFeedback('走错了：不在合法目标。')
      return false
    }

    const classification = classifyOpeningMove({
      beforeFen: parentNode.fen,
      playedSan: move.san,
      bookSan: activeNode.moveSan,
    })
    const correct = move.san === activeNode.moveSan
    record(correct, move.san, classification)
    if (!correct) {
      setMistakes((items) => [...items, activeNode.id])
      setFeedback(`错分支：${classificationText[classification]} 正确走法 ${activeNode.moveSan}`)
      return false
    }

    const reply = childrenOfOpeningNode(activeNode.id)[0]
    setFeedback(`走对了：${activeNode.movePurpose}`)
    setStep((value) => Math.min(value + (reply ? 2 : 1), moveNodes.length - 1))
    return true
  }

  function startPlayFromEnd() {
    if (!finalNode) {
      return
    }
    setPlayFen(finalNode.fen)
    setFeedback('已进入开局结束位置，继续和电脑下。')
  }

  function handlePlayFromEndMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const chess = createChess(playFen || finalNode?.fen || 'start')
    const move = chess.move({ from, to, promotion: promotion ?? 'q' })
    if (!move) {
      setFeedback('走错了：不在合法目标。')
      return false
    }
    const engineMove = chooseEngineMove(chess, 2, 'solid')
    if (engineMove) {
      chess.move(engineMove)
    }
    setPlayFen(chess.fen())
    setFeedback(engineMove ? `你走 ${move.san}，电脑回应 ${engineMove.san}。` : `你走 ${move.san}。`)
    return true
  }

  return (
    <div className="opening-trainer">
      <div className="inline-actions">
        {openingRepertoires.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === repertoire.id ? 'pill active' : 'pill'}
            onClick={() => {
              setRepertoireId(item.id)
              setStep(0)
              setPlayFen('')
            }}
          >
            {item.title}
          </button>
        ))}
      </div>

      <div className="scenario-pills">
        {modes.map((item) => (
          <button
            key={item.id}
            type="button"
            className={mode === item.id ? 'pill active' : 'pill'}
            onClick={() => {
              setMode(item.id)
              setFeedback(`${item.label} 已选择。`)
              setPlayFen('')
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <TimerBar remaining={countdown.remaining} total={timeLimitSec} />

      <div className="split-layout opening-layout">
        <div className="panel-lite">
          <h3>{repertoire.title}</h3>
          <p className="muted">当前节点：{activeNode?.moveSan || '起始'} · {activeNode?.movePurpose}</p>
          {mode === 'sequence' && (
            <button type="button" className="primary" onClick={advanceSequence}>
              显示下一步和目的
            </button>
          )}
          {mode === 'quiz' && (
            <div className="option-list">
              <p>下一步最佳走法是什么？</p>
              {quizOptions.map((option) => (
                <button key={option} type="button" className="option-card" onClick={() => answerQuiz(option)}>
                  <strong>{option}</strong>
                  <span>{option === activeNode.moveSan ? activeNode.movePurpose : '看似自然，但需要核对是否在库内。'}</span>
                </button>
              ))}
            </div>
          )}
          {mode === 'mistakeReview' && (
            <div className="scenario-list">
              {mistakes.length === 0 ? (
                <p className="muted">还没有错分支。</p>
              ) : (
                mistakes.map((id) => {
                  const node = openingNodeById.get(id)
                  return (
                    <div key={id} className="scenario-card">
                      <div>
                        <strong>{node?.moveSan}</strong>
                        <p>{node?.movePurpose}</p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}
          {mode === 'playFromEnd' && (
            <button type="button" className="primary" onClick={startPlayFromEnd}>
              跳到中局临界点
            </button>
          )}
          <div className="coach-box">
            <strong>训练反馈</strong>
            <p>{feedback}</p>
            <p className="muted">中局计划：{activeNode?.middlegamePlan}</p>
          </div>
        </div>

        <div className="panel-lite">
          <ChessBoard
            fen={boardFen}
            playerColor={repertoire.side}
            onMove={mode === 'playFromEnd' ? handlePlayFromEndMove : handleVariationMove}
            interactive={mode === 'variation' || mode === 'playFromEnd'}
            boardWidth={360}
          />
        </div>
      </div>
    </div>
  )
}
