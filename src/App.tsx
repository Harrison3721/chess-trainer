import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Brain,
  BookOpen,
  Clock3,
  Crosshair,
  Flame,
  GraduationCap,
  Shield,
  Swords,
  Target,
} from 'lucide-react'
import './App.css'
import { ChessBoard } from './components/ChessBoard'
import { BluetoothLobby } from './components/BluetoothLobby'
import { EndgameRunner } from './components/EndgameRunner'
import { HungPieceTrainer } from './components/HungPieceTrainer'
import { MetricRadar } from './components/MetricRadar'
import { OpeningTrainer } from './components/OpeningTrainer'
import { PassAndPlay } from './components/PassAndPlay'
import { PgnReviewer } from './components/PgnReviewer'
import { RetryCriticalMoment } from './components/RetryCriticalMoment'
import { TimerBar } from './components/TimerBar'
import {
  calculationQuestions,
  endgameScenarios,
  openingQuestions,
  playPresets,
  positionalQuestions,
  tacticPuzzles,
  tacticTaxonomy,
  trainingTracks,
  metricLabels,
} from './data/course'
import { demoGamePgn } from './data/demoGame'
import { extractedLessons } from './data/extractedLessons'
import { buildAssessmentReport } from './lib/assessment'
import { buildAssessmentDrillSuggestions, buildDrillSuggestions, summarizeAudits } from './lib/diagnostics'
import { analyzePlayerMove, chooseEngineMove, createChess } from './lib/engine'
import { summarizeEndgameRun as summarizeEndgameStats } from './lib/endgame'
import { summarizeEndgameRun, summarizeGameAudits, summarizePuzzleResult, summarizeWeek } from './lib/explanation'
import { buildWeeklyPlan, shouldPromptCriticalMomentRetest } from './lib/planner'
import { analyzeThreats, findHangingPieces } from './lib/safetyCheck'
import { useCountdown } from './hooks/useCountdown'
import type {
  AssessmentPayload,
  AssessmentReport,
  DrillSuggestion,
  EndgameAttempt,
  GameAudit,
  PlayPreset,
  PlayTestResult,
  PuzzleAttempt,
  OpeningAttempt,
  QuizAttempt,
  WeeklyPlan,
} from './types'

type Tab = 'overview' | 'assessment' | 'training' | 'drills' | 'lessons' | 'opening' | 'safety' | 'play' | 'review'
type TimeLimit = 10 | 20 | 30 | null
type PlayMode = 'engine' | 'pass' | 'bluetooth'

const allQuizQuestions = [...openingQuestions, ...calculationQuestions, ...positionalQuestions]

function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : initial
  })

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])

  return [value, setValue] as const
}

function SectionTitle({ icon: Icon, eyebrow, title, subtitle }: { icon: typeof Brain; eyebrow: string; title: string; subtitle: string }) {
  return (
    <div className="section-title">
      <div className="eyebrow">
        <Icon size={18} />
        <span>{eyebrow}</span>
      </div>
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
  )
}

function TimeLimitSelector({ value, onChange }: { value: TimeLimit; onChange: (value: TimeLimit) => void }) {
  const options: Array<{ label: string; value: TimeLimit }> = [
    { label: '10秒', value: 10 },
    { label: '20秒', value: 20 },
    { label: '30秒', value: 30 },
    { label: '无限制', value: null },
  ]

  return (
    <div className="scenario-pills" aria-label="限时模式">
      <span className="muted">限时：</span>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          className={value === option.value ? 'pill active' : 'pill'}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('overview')
  const [report, setReport] = usePersistentState<AssessmentReport | null>('chess-coach-report', null)
  const [plan, setPlan] = usePersistentState<WeeklyPlan | null>('chess-coach-plan', null)
  const [drills, setDrills] = usePersistentState<DrillSuggestion[]>('chess-coach-drills', [])
  const [reviews, setReviews] = usePersistentState<PlayTestResult[]>('chess-coach-reviews', [])
  const [reviewPgns, setReviewPgns] = usePersistentState<Array<{ source: string; pgn: string }>>('chess-coach-review-pgns', [])
  const [lastCriticalMomentTestAt, setLastCriticalMomentTestAt] = usePersistentState<string | null>('chess-coach-last-critical-test-at', null)

  const [puzzleAttempts, setPuzzleAttempts] = useState<PuzzleAttempt[]>([])
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([])
  const [endgameAttempts, setEndgameAttempts] = useState<EndgameAttempt[]>([])
  const [openingAttempts, setOpeningAttempts] = useState<OpeningAttempt[]>([])
  const [playTests, setPlayTests] = useState<PlayTestResult[]>([])
  const [activeEndgameId, setActiveEndgameId] = useState(endgameScenarios[0].id)
  const [timeLimit, setTimeLimit] = useState<TimeLimit>(null)
  const [timeouts, setTimeouts] = useState(0)
  const [preCheckFailures, setPreCheckFailures] = useState(0)
  const [hungPieceAccuracy, setHungPieceAccuracy] = useState(1)

  const [tacticIndex, setTacticIndex] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [puzzleFen, setPuzzleFen] = useState(tacticPuzzles[0].fen)
  const [puzzleFeedback, setPuzzleFeedback] = useState('')
  const [quizIndex, setQuizIndex] = useState(0)
  const [playPreset, setPlayPreset] = useState<PlayPreset>(playPresets[0])
  const [playMode, setPlayMode] = useState<PlayMode>('engine')
  const [coachNote, setCoachNote] = useState('准备好了就下第一步。')
  const [playFen, setPlayFen] = useState(playPreset.fen === 'start' ? createChess('start').fen() : playPreset.fen)
  const [lastPlayMove, setLastPlayMove] = useState<{ from: string; to: string } | null>(null)
  const [playOrientation, setPlayOrientation] = useState<'white' | 'black'>('white')
  const [playAudits, setPlayAudits] = useState<GameAudit[]>([])
  const [moveStartAt, setMoveStartAt] = useState(Date.now())
  const [moveCount, setMoveCount] = useState(0)
  const [lastOutcome, setLastOutcome] = useState<string>('暂无复盘')
  const [showPgnReviewer, setShowPgnReviewer] = useState(false)
  const [showRetryCritical, setShowRetryCritical] = useState(false)
  const [criticalMomentPrompt, setCriticalMomentPrompt] = useState('')
  const [expandedLesson, setExpandedLesson] = useState<number | null>(1)
  const [reviewImportPgn, setReviewImportPgn] = useState<string | undefined>()

  const puzzle = tacticPuzzles[tacticIndex]
  const currentQuiz = allQuizQuestions[quizIndex]
  const handleTacticTimeout = useCallback(() => {
    const attempt: PuzzleAttempt = {
      puzzleId: puzzle.id,
      correct: false,
      elapsedSec: timeLimit ?? puzzle.idealTimeSec,
      usedHint: showHint,
      firstMoveCorrect: false,
      missedCounterplay: true,
      foundAlternative: false,
      timeout: true,
    }
    setPuzzleAttempts((items) => [...items, attempt])
    setTimeouts((value) => value + 1)
    setPuzzleFeedback(`超时：最佳手是 ${puzzle.solution}。`)
    setTacticIndex((index) => Math.min(index + 1, tacticPuzzles.length - 1))
  }, [puzzle.id, puzzle.idealTimeSec, puzzle.solution, showHint, timeLimit])
  const { remaining: tacticRemaining, reset: resetTacticTimer } = useCountdown(timeLimit, handleTacticTimeout)

  useEffect(() => {
    setPuzzleFen(puzzle.fen)
    setPuzzleFeedback('')
    setShowHint(false)
    setMoveStartAt(Date.now())
    resetTacticTimer(timeLimit ?? 0)
  }, [puzzle.fen, resetTacticTimer, timeLimit])

  useEffect(() => {
    if (shouldPromptCriticalMomentRetest(lastCriticalMomentTestAt)) {
      setCriticalMomentPrompt('该重新测试上次的薄弱项了。')
    }
  }, [lastCriticalMomentTestAt])

  const assessmentProgress = useMemo(() => {
    return {
      tactics: puzzleAttempts.length,
      quizzes: quizAttempts.length,
      endgames: endgameAttempts.length,
      playTests: playTests.length,
    }
  }, [endgameAttempts.length, playTests.length, puzzleAttempts.length, quizAttempts.length])

  function resetPlayBoard(preset: PlayPreset) {
    const chess = createChess(preset.fen)
    setPlayPreset(preset)
    setPlayFen(chess.fen())
    setLastPlayMove(null)
    setPlayAudits([])
    setMoveStartAt(Date.now())
    setMoveCount(0)
    setPlayOrientation(preset.playerColor)
    setCoachNote(preset.coachMode === 'teaching' ? '教学模式会在严重失误前提醒你。' : '正式模式不打断你，只在赛后复盘。')
  }

  function openDemoGameReview() {
    setReviewImportPgn(demoGamePgn)
    setShowPgnReviewer(true)
    setActiveTab('review')
  }

  function recordPuzzleAttempt(correct: boolean, playedMove?: string) {
    const elapsedSec = Math.max(1, Math.round((Date.now() - moveStartAt) / 1000))
    const attempt: PuzzleAttempt = {
      puzzleId: puzzle.id,
      correct,
      elapsedSec,
      usedHint: showHint,
      firstMoveCorrect: correct,
      missedCounterplay: !correct && elapsedSec > puzzle.idealTimeSec,
      foundAlternative: false,
    }

    setPuzzleAttempts((items) => [...items, attempt])
    setPuzzleFeedback(correct ? '正确' : `走错了：${playedMove ?? '这步'}。最佳手是 ${puzzle.solution}。`)
    setCoachNote(summarizePuzzleResult(attempt, puzzle))
    resetTacticTimer(timeLimit ?? 0)

    if (correct) {
      setMoveStartAt(Date.now())
      window.setTimeout(() => {
        setTacticIndex((index) => Math.min(index + 1, tacticPuzzles.length - 1))
      }, 250)
    }
  }

  function handlePuzzleMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const chess = createChess(puzzleFen)
    const move = chess.move({ from, to, promotion })
    if (!move) {
      setPuzzleFeedback('走错了：不在合法目标。')
      return false
    }

    const correct = move.san === puzzle.solution
    recordPuzzleAttempt(correct, move.san)

    if (!correct) {
      return false
    }

    setPuzzleFen(chess.fen())
    return true
  }

  function handleQuizAnswer(correct: boolean) {
    const elapsedSec = Math.max(1, Math.round((Date.now() - moveStartAt) / 1000))
    setQuizAttempts((items) => [...items, { questionId: currentQuiz.id, correct, elapsedSec }])
    setMoveStartAt(Date.now())
    setQuizIndex((index) => Math.min(index + 1, allQuizQuestions.length - 1))
  }

  function completeAssessment() {
    const payload: AssessmentPayload = {
      puzzleAttempts,
      quizAttempts,
      endgameAttempts,
      openingAttempts,
      playTests,
      preCheckFailures,
      hungPieceAccuracy,
      timeouts,
    }
    const nextReport = buildAssessmentReport(payload)
    setReport(nextReport)
    setPlan(buildWeeklyPlan(nextReport))
    setDrills([
      ...buildAssessmentDrillSuggestions(nextReport),
      ...playTests.flatMap((game) => buildDrillSuggestions(game.audits)),
    ])
    setActiveTab('training')
  }

  function handlePlayMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const chess = createChess(playFen)
    const candidate = chess.move({ from, to, promotion: promotion ?? 'q' })
    if (!candidate) {
      setCoachNote('走错了：不在合法目标。')
      return false
    }

    chess.undo()
    const audit = analyzePlayerMove(
      chess,
      candidate.san,
      playPreset.difficulty,
      playPreset.style,
      Date.now() - moveStartAt,
    )

    if (audit === null) {
      setCoachNote('走错了：不在合法目标。')
      return false
    }

    setPlayAudits((items) => [...items, audit])
    setPlayFen(chess.fen())
    setLastPlayMove({ from, to })
    setMoveCount((value) => value + 1)
    setPlayOrientation(playPreset.playerColor)

    if (chess.isGameOver() || moveCount + 1 >= playPreset.moveBudget) {
      finalizePlayTest(chess, [...playAudits, audit])
      return true
    }

    const engineMove = chooseEngineMove(chess, playPreset.difficulty, playPreset.style)
    if (engineMove) {
      chess.move(engineMove)
      setLastPlayMove({ from: engineMove.from, to: engineMove.to })
    }

    setPlayFen(chess.fen())
    setMoveStartAt(Date.now())
    setCoachNote(
      playPreset.coachMode === 'semi' && audit.issue !== 'ok'
        ? `你可能漏看了 ${postMoveSafetyNote(chess)}。${audit.explanation}`
        : '轮到你了，先看将军、吃子和无保护子。',
    )

    if (chess.isGameOver() || moveCount + 1 >= playPreset.moveBudget) {
      finalizePlayTest(chess, [...playAudits, audit])
    }

    return true
  }

  function buildPreMoveCheck(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const chess = createChess(playFen)
    const candidate = chess.move({ from, to, promotion: promotion ?? 'q' })
    if (!candidate) {
      return null
    }
    chess.undo()
    const audit = analyzePlayerMove(
      chess,
      candidate.san,
      playPreset.difficulty,
      playPreset.style,
      Date.now() - moveStartAt,
    )
    if (playPreset.coachMode !== 'teaching' || !audit || audit.issue === 'ok') {
      return null
    }
    return {
      threat: analyzeThreats(chess, lastPlayMove),
      hangingPieces: findHangingPieces(chess, chess.turn()),
    }
  }

  function postMoveSafetyNote(chess: ReturnType<typeof createChess>) {
    const threat = analyzeThreats(chess, lastPlayMove)
    const hanging = findHangingPieces(chess, chess.turn())
    return hanging.length > 0 ? `${hanging.length} 个无保护子` : threat.label
  }

  function finalizePlayTest(chess: ReturnType<typeof createChess>, audits: GameAudit[]) {
    const outcome = chess.isCheckmate()
      ? chess.turn() === (playPreset.playerColor === 'white' ? 'b' : 'w')
        ? 'win'
        : 'loss'
      : chess.isDraw()
        ? 'draw'
        : audits.filter((audit) => audit.issue === 'blunder').length >= 2
          ? 'loss'
          : 'draw'

    const result: PlayTestResult = {
      presetId: playPreset.id,
      outcome,
      elapsedSec: Math.max(1, Math.round((Date.now() - moveStartAt) / 1000)),
      audits,
    }

    setPlayTests((items) => {
      const filtered = items.filter((item) => item.presetId !== result.presetId)
      return [...filtered, result]
    })
    setReviews((items) => {
      const filtered = items.filter((item) => item.presetId !== result.presetId)
      return [...filtered, result]
    })
    setLastOutcome(`${playPreset.title}：${outcome === 'win' ? '通过' : outcome === 'draw' ? '中性' : '需补课'}`)
    setCoachNote(summarizeGameAudits(audits))
  }

  function recordExternalReview(result: PlayTestResult, pgn: string) {
    const nextPlayTests = [...playTests, result]
    setPlayTests(nextPlayTests)
    setReviews((items) => [...items, result])
    setReviewPgns((items) => [...items, { source: result.presetId, pgn }])
    setDrills((items) => [...items, ...buildDrillSuggestions(result.audits)])
    if (report) {
      const nextReport = buildAssessmentReport({
        puzzleAttempts,
        quizAttempts,
        endgameAttempts,
        openingAttempts,
        playTests: nextPlayTests,
        preCheckFailures,
        hungPieceAccuracy,
        timeouts,
      })
      setReport(nextReport)
      setPlan(buildWeeklyPlan(nextReport))
    }
    setLastOutcome(`${result.presetId === 'bluetooth' ? '蓝牙联机' : '本地双人'}：已进入复盘`)
  }

  function completeEndgame(attempt: EndgameAttempt) {
    const duplicate = endgameAttempts.some((item) => item.scenarioId === attempt.scenarioId)
    if (duplicate) {
      return
    }

    setEndgameAttempts((items) => [...items, attempt])
    setMoveStartAt(Date.now())
  }

  const latestReview = reviews.at(-1)
  const latestSummary = latestReview ? summarizeAudits(latestReview.audits) : null
  const activeEndgame = endgameScenarios.find((scenario) => scenario.id === activeEndgameId) ?? endgameScenarios[0]
  const endgameSummary = summarizeEndgameStats(endgameAttempts)
  const latestEndgameAttempt = endgameAttempts.at(-1)

  return (
    <div className="app-shell">
      <header className="hero-panel">
        <div className="hero-copy">
          <div className="eyebrow strong">CHESS COACH CN</div>
          <h1>中文国际象棋教学 App</h1>
          <p>
            测试水平 → 找出弱点 → 安排专项训练 → 进行实战 → 复盘错误 → 生成下一轮训练。
          </p>
          <div className="hero-actions">
            <button type="button" className="primary" onClick={() => setActiveTab('assessment')}>
              开始综合评估
            </button>
            <button type="button" className="ghost" onClick={() => setActiveTab('play')}>
              进入对战与复盘
            </button>
          </div>
        </div>
        <div className="hero-grid">
          <div className="glass-card">
            <span>评估目标</span>
            <strong>30-60 分钟</strong>
          </div>
          <div className="glass-card">
            <span>训练节奏</span>
            <strong>{plan?.dailyTotalMin ?? 30} 分钟/天</strong>
          </div>
          <div className="glass-card">
            <span>最新状态</span>
            <strong>{report ? '已生成能力雷达' : '待首次评估'}</strong>
          </div>
        </div>
      </header>

      <nav className="tab-bar">
        {[
          ['overview', '总览'],
          ['assessment', '评估'],
          ['training', '计划'],
          ['drills', '专项'],
          ['lessons', '课时'],
          ['opening', '开局'],
          ['safety', '安全'],
          ['play', '对战'],
          ['review', '复盘'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={activeTab === key ? 'tab active' : 'tab'}
            onClick={() => setActiveTab(key as Tab)}
          >
            {label}
          </button>
        ))}
      </nav>

      {activeTab === 'overview' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Target}
              eyebrow="核心模块"
              title="首版已经打通的训练闭环"
              subtitle="不是只放几个题目，而是从评估到计划到对战再到诊断的一条完整链路。"
            />
            <div className="module-grid">
              <article className="module-card">
                <Brain />
                <h3>首次综合评估</h3>
                <p>战术、残局、开局理解、计算、位置判断与测试对局汇总成能力雷达。</p>
              </article>
              <article className="module-card">
                <Clock3 />
                <h3>智能训练计划</h3>
                <p>根据弱项自动生成每日 30 分钟结构与每周复盘节奏。</p>
              </article>
              <article className="module-card">
                <Crosshair />
                <h3>专项训练体系</h3>
                <p>绝杀、混合战术、残局实战、个人开局库四条主训练线。</p>
              </article>
              <article className="module-card">
                <Swords />
                <h3>人机与双人</h3>
                <p>支持正式、半教学、教学模式，以及同机面对面对战架构。</p>
              </article>
              <article className="module-card">
                <Shield />
                <h3>对局后诊断</h3>
                <p>把复盘错误自动映射成薄弱能力，再回流到专项题目。</p>
              </article>
              <article className="module-card">
                <GraduationCap />
                <h3>中文讲解</h3>
                <p>所有解释、计划和复盘建议都用中文表达，适合长期自学。</p>
              </article>
            </div>
          </section>

          <section className="split-layout">
            <div className="panel">
              <SectionTitle
                icon={Flame}
                eyebrow="战术覆盖"
                title="首版战术词典"
                subtitle="先内置高频主题，后续继续扩充题库时不需要改评分系统。"
              />
              <div className="pill-list">
                {tacticTaxonomy.map((item) => (
                  <span key={item} className="pill">
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="panel">
              <SectionTitle
                icon={GraduationCap}
                eyebrow="专项体系"
                title="训练轨道"
                subtitle="每条轨道都对应独立数据结构，后面可以继续加题。"
              />
              <div className="track-list">
                {trainingTracks.map((track) => (
                  <div key={track.title} className="track-card">
                    <h3>{track.title}</h3>
                    <ul>
                      {track.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>
      )}

      {activeTab === 'assessment' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Brain}
              eyebrow="首次评估"
              title="综合测试"
              subtitle="首版以可运行 MVP 方式覆盖六大模块，评估结果会生成能力雷达与训练计划。"
            />
            <div className="stats-row">
              <div className="stat-card">
                <span>战术题</span>
                <strong>{assessmentProgress.tactics}/{tacticPuzzles.length}</strong>
              </div>
              <div className="stat-card">
                <span>理解题</span>
                <strong>{assessmentProgress.quizzes}/{allQuizQuestions.length}</strong>
              </div>
              <div className="stat-card">
                <span>残局</span>
                <strong>{assessmentProgress.endgames}/{endgameScenarios.length}</strong>
              </div>
              <div className="stat-card">
                <span>开局训练</span>
                <strong>{openingAttempts.length}</strong>
              </div>
              <div className="stat-card">
                <span>测试对局</span>
                <strong>{assessmentProgress.playTests}/{playPresets.length}</strong>
              </div>
            </div>
          </section>

          <section className="split-layout">
            <div className="panel">
              <h3>{puzzle.title}</h3>
              <p className="muted">{puzzle.category} · 点击源格子，再点击目标格子完成推荐着法。</p>
              <TimeLimitSelector value={timeLimit} onChange={setTimeLimit} />
              <TimerBar remaining={tacticRemaining} total={timeLimit} />
              <div className="board-wrap">
                <ChessBoard
                  fen={puzzleFen}
                  playerColor={createChess(puzzle.fen).turn() === 'w' ? 'white' : 'black'}
                  onMove={handlePuzzleMove}
                  boardWidth={360}
                />
              </div>
              <div className="inline-actions">
                <button type="button" className="ghost" onClick={() => setShowHint((value) => !value)}>
                  {showHint ? '隐藏' : '提示'}
                </button>
              </div>
              {puzzleFeedback && <p className="move-error">{puzzleFeedback}</p>}
              {showHint && <p className="hint">{puzzle.hint}</p>}
            </div>

            <div className="panel">
              <h3>{currentQuiz.title}</h3>
              <p>{currentQuiz.prompt}</p>
              <div className="option-list">
                {currentQuiz.options.map((option) => (
                  <button key={option.id} type="button" className="option-card" onClick={() => handleQuizAnswer(option.correct)}>
                    <strong>{option.label}</strong>
                    <span>{option.explanation}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="split-layout">
            <div className="panel">
              <h3>残局测试</h3>
              <p className="muted">
                完成度 {endgameSummary.completionRate}% · 赢棋 {endgameSummary.wins} · 守和 {endgameSummary.holds} · 失误 {endgameSummary.mistakes}
              </p>
              <div className="scenario-list">
                {endgameScenarios.map((scenario) => (
                  <div key={scenario.id} className="scenario-card">
                    <div>
                      <strong>{scenario.title}</strong>
                      <p>{scenario.goal}</p>
                    </div>
                    <div className="inline-actions">
                      <button type="button" className="ghost" onClick={() => setActiveEndgameId(scenario.id)}>
                        开局
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel">
              <h3>残局实战</h3>
              <TimeLimitSelector value={timeLimit} onChange={setTimeLimit} />
              <EndgameRunner
                scenario={activeEndgame}
                onComplete={(attempt) => {
                  if (attempt.timeout) {
                    setTimeouts((value) => value + 1)
                  }
                  completeEndgame(attempt)
                  setCoachNote(summarizeEndgameRun(attempt, activeEndgame))
                }}
                timeLimitSec={timeLimit}
              />
              {latestEndgameAttempt && <p className="hint">{summarizeEndgameRun(latestEndgameAttempt, activeEndgame)}</p>}
            </div>
          </section>

          <section className="split-layout">
            <div className="panel">
              <h3>测试对局预设</h3>
              <div className="scenario-list">
                {playPresets.map((preset) => (
                  <div key={preset.id} className="scenario-card">
                    <div>
                      <strong>{preset.title}</strong>
                      <p>{preset.description}</p>
                    </div>
                    <button type="button" className="ghost" onClick={() => {
                      resetPlayBoard(preset)
                      setActiveTab('play')
                    }}>
                      去完成这盘测试
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel">
              <h3>开局训练入口</h3>
              <p className="muted">开局尝试会进入综合评估，用来调整开局理解分数。</p>
              <button type="button" className="primary" onClick={() => setActiveTab('opening')}>
                进入个人开局库
              </button>
            </div>
          </section>

          <section className="panel action-panel">
            <p>{coachNote}</p>
            <button
              type="button"
              className="primary"
              onClick={completeAssessment}
              disabled={puzzleAttempts.length === 0 || quizAttempts.length === 0}
            >
              生成综合报告
            </button>
          </section>
        </main>
      )}

      {activeTab === 'training' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Target}
              eyebrow="综合报告"
              title={report ? '能力雷达已生成' : '先完成评估'}
              subtitle={report?.headline ?? '完成首次测试后，这里会出现综合画像和训练建议。'}
            />
            {report ? (
              <div className="report-layout">
                <MetricRadar metrics={report.metrics} />
                <div className="report-copy">
                  <h3>训练结论</h3>
                  <p>{report.headline}</p>
                  <ul>
                    {report.recommendations.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="muted">还没有评估数据。</p>
            )}
          </section>

          <section className="panel">
            <SectionTitle
              icon={Clock3}
              eyebrow="智能计划"
              title={plan ? `每日 ${plan.dailyTotalMin} 分钟计划` : '待生成计划'}
              subtitle="结构接近你要求的 5+8+7+5+5，每周再安排慢棋、复盘和小测。"
            />
            {plan ? (
              <div className="plan-layout">
                <div className="timeline">
                  {plan.dailyBlocks.map((block) => (
                    <div key={`${block.label}-${block.focus}`} className="timeline-item">
                      <span>{block.durationMin} 分钟</span>
                      <div>
                        <strong>{block.label}</strong>
                        <p>{block.activity}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="weekly-notes">
                  <h3>每周安排</h3>
                  <ul>
                    {plan.weeklyAssignments.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  <h3>动态调整</h3>
                  <ul>
                    {plan.adaptiveNotes.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {report && (
                    <>
                      <h3>教练提示</h3>
                      <p>{summarizeWeek(report, plan)}</p>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="muted">评估后自动生成。</p>
            )}
          </section>
        </main>
      )}

      {activeTab === 'drills' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Crosshair}
              eyebrow="专项训练"
              title="根据错误自动长出来的题目方向"
              subtitle="这里的内容既可以来自首次评估，也可以来自每盘实战复盘。"
            />
            <div className="module-grid">
              {drills.length > 0 ? (
                drills.map((drill) => (
                  <article key={`${drill.title}-${drill.reason}`} className="module-card">
                    <h3>{drill.title}</h3>
                    <p>{drill.reason}</p>
                  </article>
                ))
              ) : (
                <article className="module-card">
                  <h3>等待实战数据</h3>
                  <p>先去完成评估或下几盘测试对局，这里就会自动出现专项补课方向。</p>
                </article>
              )}
            </div>
          </section>
        </main>
      )}

      {activeTab === 'lessons' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={GraduationCap}
              eyebrow="社团教案"
              title="18 课时教学课程"
              subtitle="从 Word 教案提取教学内容、教学过程和反思，并关联到能力维度。"
            />
            <div className="inline-actions">
              <button type="button" className="primary" onClick={openDemoGameReview}>
                查看演示对局
              </button>
            </div>
            <div className="lesson-grid">
              {extractedLessons.map((lesson) => (
                <article key={lesson.lessonNumber} className="lesson-card">
                  <button
                    type="button"
                    className="lesson-toggle"
                    onClick={() => setExpandedLesson((current) => (current === lesson.lessonNumber ? null : lesson.lessonNumber))}
                    aria-expanded={expandedLesson === lesson.lessonNumber}
                  >
                    <span>第 {lesson.lessonNumber} 课</span>
                    <strong>{lesson.title}</strong>
                  </button>
                  <div className="lesson-meta">
                    {lesson.relatedMetricFocus && <span className="pill">{metricLabels[lesson.relatedMetricFocus]}</span>}
                    {lesson.keyTerms?.slice(0, 4).map((term) => (
                      <span key={term} className="pill muted-pill">
                        {term}
                      </span>
                    ))}
                  </div>
                  {expandedLesson === lesson.lessonNumber && (
                    <div className="lesson-detail">
                      <strong>教学内容</strong>
                      <ul>
                        {lesson.objectives.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                      <strong>教学过程</strong>
                      <p>{lesson.process}</p>
                      <strong>教学反思及成果</strong>
                      <p>{lesson.reflection}</p>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        </main>
      )}

      {activeTab === 'opening' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={BookOpen}
              eyebrow="个人开局库"
              title="开局训练"
              subtitle="按顺序记忆、随机抽查、对方变化、错分支复习和从开局结束继续下。"
            />
            <TimeLimitSelector value={timeLimit} onChange={setTimeLimit} />
            <OpeningTrainer
              onAttempt={(attempt) => {
                if (attempt.timeout) {
                  setTimeouts((value) => value + 1)
                }
                setOpeningAttempts((items) => [...items, attempt])
              }}
              timeLimitSec={timeLimit}
            />
          </section>
        </main>
      )}

      {activeTab === 'safety' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Shield}
              eyebrow="漏子检查"
              title="无保护子专项训练"
              subtitle="30 秒内找出双方所有被攻击且没有己方保护的棋子，错题会回到训练反馈里。"
            />
            <HungPieceTrainer onAccuracyChange={setHungPieceAccuracy} />
          </section>
        </main>
      )}

      {activeTab === 'play' && (
        <main className="page">
          <section className="panel">
            <div className="scenario-pills" aria-label="对战模式">
              {[
                ['engine', '人机对战'],
                ['pass', '本地双人'],
                ['bluetooth', '蓝牙联机'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={playMode === key ? 'pill active' : 'pill'}
                  onClick={() => setPlayMode(key as PlayMode)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
          {playMode === 'engine' && (
          <section className="split-layout">
            <div className="panel">
              <SectionTitle
                icon={Swords}
                eyebrow="人机对战"
                title={playPreset.title}
                subtitle={playPreset.description}
              />
              <div className="scenario-pills">
                {playPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={playPreset.id === preset.id ? 'pill active' : 'pill'}
                    onClick={() => resetPlayBoard(preset)}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
              <div className="board-wrap">
                <ChessBoard
                  fen={playFen}
                  playerColor={playOrientation}
                  onMove={handlePlayMove}
                  interactive={playPreset.coachMode === 'teaching' ? 'check-required' : playPreset.coachMode === 'semi' ? 'post-check' : 'free'}
                  getPreMoveCheck={buildPreMoveCheck}
                  onPreMoveCheckFail={(reason) => {
                    setPreCheckFailures((value) => value + 1)
                    setCoachNote(reason)
                  }}
                  lastMove={lastPlayMove}
                  boardWidth={400}
                />
              </div>
              <div className="coach-box">
                <strong>教练提示</strong>
                <p>{coachNote}</p>
                <p className="muted">最近结果：{lastOutcome}</p>
              </div>
            </div>

            <div className="panel">
              <h3>模式说明</h3>
              <ul>
                <li>教学模式：问题手落子前必须完成三问安全检查。</li>
                <li>半教学模式：走完后提醒你可能漏看了什么，走子不回退。</li>
                <li>正式模式：对局期间不提示，结束后统一复盘。</li>
              </ul>
              <h3>已实现的对战范围</h3>
              <ul>
                <li>不同风格电脑：进攻型、防守型、稳健型、残局型。</li>
                <li>指定局面开始：开局、中局优势、中局劣势、残局。</li>
                <li>同机双人架构已预留，后续可继续接蓝牙联机。</li>
              </ul>
            </div>
          </section>
          )}
          {playMode === 'pass' && (
            <section className="panel">
              <SectionTitle
                icon={Swords}
                eyebrow="本地面对面"
                title="一部手机轮流下"
                subtitle="每步走完先遮挡，再点击继续翻转棋盘交给对方。"
              />
              <PassAndPlay onReviewSaved={recordExternalReview} />
            </section>
          )}
          {playMode === 'bluetooth' && (
            <section className="panel">
              <SectionTitle
                icon={Swords}
                eyebrow="蓝牙联机"
                title="协议层与 Mock 大厅"
                subtitle="本轮不调用真蓝牙 SDK，先交付可测协议、适配器和 UI 流程。"
              />
              <BluetoothLobby
                onReviewSaved={recordExternalReview}
                onFallback={() => setPlayMode('pass')}
              />
            </section>
          )}
        </main>
      )}

      {activeTab === 'review' && (
        <main className="page">
          <section className="panel">
            <SectionTitle
              icon={Shield}
              eyebrow="诊断闭环"
              title="对局后自动复盘"
              subtitle="完成对局 → 识别错误类型 → 找出薄弱能力 → 生成专项题目。"
            />
            <div className="inline-actions">
              <button type="button" className="primary" onClick={() => setShowPgnReviewer((value) => !value)}>
                导入 PGN
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => setShowRetryCritical((value) => !value)}
                disabled={!latestReview}
              >
                重新挑战最近关键局面
              </button>
            </div>
            {criticalMomentPrompt && <p className="hint">{criticalMomentPrompt}</p>}
            {showPgnReviewer && <PgnReviewer initialPgn={reviewImportPgn} />}
            {showRetryCritical && latestReview && (
              <RetryCriticalMoment
                audits={latestReview.audits}
                onComplete={(stats) => {
                  setLastCriticalMomentTestAt(new Date().toISOString())
                  setReviews((items) => {
                    const copy = [...items]
                    const last = copy.at(-1)
                    if (last) {
                      copy[copy.length - 1] = { ...last, retryStats: stats }
                    }
                    return copy
                  })
                  setCriticalMomentPrompt('')
                }}
              />
            )}
            {latestReview && latestSummary ? (
              <div className="review-layout">
                <div className="review-card">
                  <h3>
                    最近一盘：
                    {playPresets.find((preset) => preset.id === latestReview.presetId)?.title ??
                      (latestReview.presetId === 'bluetooth' ? '蓝牙联机' : '本地双人')}
                  </h3>
                  <p>{latestSummary.summary}</p>
                  <p>{summarizeGameAudits(latestReview.audits)}</p>
                  <ul>
                    {latestReview.audits.slice(-5).map((audit, index) => (
                      <li key={`${audit.san}-${index}`}>
                        {audit.san} · {audit.issue} · {audit.explanation}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="review-card">
                  <h3>建议回炉训练</h3>
                  <ul>
                    {buildDrillSuggestions(latestReview.audits).map((drill) => (
                      <li key={drill.title}>
                        <strong>{drill.title}</strong>：{drill.reason}
                      </li>
                    ))}
                  </ul>
                </div>
                {reviewPgns.at(-1) && (
                  <div className="review-card">
                    <h3>完整 PGN</h3>
                    <textarea readOnly className="pgn-box" value={reviewPgns.at(-1)?.pgn} aria-label="复盘 PGN" />
                  </div>
                )}
              </div>
            ) : (
              <p className="muted">还没有复盘数据。去“对战”页完成一盘测试即可生成。</p>
            )}
          </section>
        </main>
      )}
    </div>
  )
}

export default App
