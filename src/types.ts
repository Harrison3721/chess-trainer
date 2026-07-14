export type MetricKey =
  | 'tacticsRecognition'
  | 'calculationAccuracy'
  | 'openingUnderstanding'
  | 'endgameTechnique'
  | 'positionalJudgement'
  | 'defense'
  | 'timeManagement'
  | 'pieceSafety'

export type WeightedMetrics = Partial<Record<MetricKey, number>>

export interface MetricScore {
  key: MetricKey
  label: string
  score: number
  summary: string
}

export interface TacticPuzzle {
  id: string
  title: string
  category: string
  fen: string
  solution: string
  hint: string
  explanation: string
  difficulty: 1 | 2 | 3
  metricFocus: MetricKey
  idealTimeSec: number
}

export interface QuizOption {
  id: string
  label: string
  correct: boolean
  explanation: string
}

export interface QuizQuestion {
  id: string
  category: 'opening' | 'calculation' | 'positional'
  title: string
  prompt: string
  options: QuizOption[]
  difficulty: 1 | 2 | 3
  metricFocus: MetricKey
}

export interface EndgameScenario {
  id: string
  title: string
  fen: string
  goal: string
  playerColor: 'white' | 'black'
  moveBudget: number
  difficulty: 1 | 2 | 3
}

export interface PlayPreset {
  id: string
  title: string
  description: string
  fen: string
  playerColor: 'white' | 'black'
  coachMode: 'teaching' | 'semi' | 'formal'
  style: 'aggressive' | 'defensive' | 'solid' | 'endgame'
  difficulty: 1 | 2 | 3
  moveBudget: number
}

export interface PuzzleAttempt {
  puzzleId: string
  correct: boolean
  elapsedSec: number
  usedHint: boolean
  firstMoveCorrect: boolean
  missedCounterplay: boolean
  foundAlternative: boolean
  timeout?: boolean
}

export interface QuizAttempt {
  questionId: string
  correct: boolean
  elapsedSec: number
}

export interface EndgameAttempt {
  scenarioId: string
  outcome: 'win' | 'draw' | 'loss'
  elapsedSec: number
  movesUsed: number
  playerColor?: 'white' | 'black'
  goal?: 'win' | 'draw'
  completionReason?: 'checkmate' | 'draw' | 'stalemate' | 'insufficientMaterial' | 'threefoldRepetition' | 'moveBudget'
  forcedDraw?: boolean
  fromWinningToDraw?: boolean
  timeout?: boolean
}

export interface OpeningAttempt {
  repertoireId: string
  mode: 'sequence' | 'quiz' | 'variation' | 'mistakeReview' | 'playFromEnd'
  nodeId: string
  moveSan: string
  correct: boolean
  classification:
    | 'badMove'
    | 'offBookPlayable'
    | 'transposesToGoodLine'
    | 'principledRecovery'
  elapsedSec: number
  timeout?: boolean
}

export interface GameAudit {
  moveNumber: number
  san: string
  beforeFen: string
  afterFen: string
  bestMove: string
  playedScore: number
  bestScore: number
  issue: 'ok' | 'inaccuracy' | 'mistake' | 'blunder'
  issueType: 'pieceSafety' | 'defense' | 'timeManagement' | 'calculationAccuracy'
  explanation: string
  elapsedMs: number
}

export interface SanMove {
  ply: number
  moveNumber: number
  color: 'w' | 'b'
  san: string
  from: string
  to: string
  beforeFen: string
  afterFen: string
}

export interface RetryStats {
  blunderKey: string
  passedOn: 'first' | 'retry' | 'gave-up'
  similarPuzzleIds: string[]
}

export interface PlayTestResult {
  presetId: string
  outcome: 'win' | 'draw' | 'loss'
  elapsedSec: number
  audits: GameAudit[]
  retryStats?: RetryStats
}

export interface AssessmentPayload {
  puzzleAttempts: PuzzleAttempt[]
  quizAttempts: QuizAttempt[]
  endgameAttempts: EndgameAttempt[]
  openingAttempts?: OpeningAttempt[]
  playTests: PlayTestResult[]
  preCheckFailures?: number
  hungPieceAccuracy?: number
  timeouts?: number
}

export interface AssessmentReport {
  metrics: MetricScore[]
  headline: string
  recommendations: string[]
  weakAreas: MetricKey[]
  strongestArea: MetricKey
}

export interface DailyPlanBlock {
  label: string
  durationMin: number
  focus: MetricKey
  activity: string
}

export interface WeeklyPlan {
  dailyTotalMin: number
  dailyBlocks: DailyPlanBlock[]
  weeklyAssignments: string[]
  adaptiveNotes: string[]
  reviewSchedule: { nextCriticalMomentTestAt: string; drillRefreshAt: string }
}

export interface DrillSuggestion {
  title: string
  focus: MetricKey
  reason: string
  template?: string
  timed?: boolean
}
