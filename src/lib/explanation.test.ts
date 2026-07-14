import { describe, expect, it } from 'vitest'
import { tacticPuzzles } from '../data/course'
import type { AssessmentReport, EndgameAttempt, EndgameScenario, GameAudit, PuzzleAttempt, WeeklyPlan } from '../types'
import { summarizeEndgameRun, summarizeGameAudits, summarizePuzzleResult, summarizeWeek } from './explanation'

const puzzle = tacticPuzzles[0]

describe('chinese explanations', () => {
  it('summarizes puzzle attempts in Chinese for multiple outcomes', () => {
    const attempts: PuzzleAttempt[] = [
      { puzzleId: puzzle.id, correct: true, elapsedSec: 8, usedHint: false, firstMoveCorrect: true, missedCounterplay: false, foundAlternative: false },
      { puzzleId: puzzle.id, correct: true, elapsedSec: 40, usedHint: true, firstMoveCorrect: true, missedCounterplay: false, foundAlternative: false },
      { puzzleId: puzzle.id, correct: false, elapsedSec: 50, usedHint: false, firstMoveCorrect: false, missedCounterplay: true, foundAlternative: false, timeout: true },
    ]
    for (const attempt of attempts) {
      expect(summarizePuzzleResult(attempt, puzzle)).toMatch(/[\u4e00-\u9fa5]/)
    }
  })

  it('summarizes endgame attempts in Chinese for multiple outcomes', () => {
    const scenario: EndgameScenario = { id: 's', title: '后王杀王', fen: 'start', goal: '赢棋', playerColor: 'white', moveBudget: 20, difficulty: 1 }
    const attempts: EndgameAttempt[] = [
      { scenarioId: 's', outcome: 'win', elapsedSec: 30, movesUsed: 12 },
      { scenarioId: 's', outcome: 'draw', elapsedSec: 40, movesUsed: 20, fromWinningToDraw: true },
      { scenarioId: 's', outcome: 'loss', elapsedSec: 50, movesUsed: 20 },
    ]
    for (const attempt of attempts) {
      expect(summarizeEndgameRun(attempt, scenario)).toMatch(/[\u4e00-\u9fa5]/)
    }
  })

  it('summarizes game audits in Chinese for multiple severities', () => {
    const audits: GameAudit[] = ['inaccuracy', 'mistake', 'blunder'].map((issue, index) => ({
      moveNumber: index + 1,
      san: 'e4',
      beforeFen: 'start',
      afterFen: 'start',
      bestMove: 'd4',
      playedScore: 0,
      bestScore: 300 + index * 100,
      issue: issue as GameAudit['issue'],
      issueType: 'calculationAccuracy',
      explanation: '测试',
      elapsedMs: 1000,
    }))
    expect(summarizeGameAudits(audits)).toMatch(/严重失误|错误|小疑问/)
    expect(summarizeGameAudits([])).toMatch(/没有明显/)
  })

  it('summarizes weeks in Chinese for multiple weak area sets', () => {
    const reports: AssessmentReport[] = [
      { metrics: [], headline: '测试', recommendations: [], weakAreas: ['pieceSafety', 'defense', 'calculationAccuracy'], strongestArea: 'openingUnderstanding' },
      { metrics: [], headline: '测试', recommendations: [], weakAreas: ['endgameTechnique', 'timeManagement', 'defense'], strongestArea: 'tacticsRecognition' },
      { metrics: [], headline: '测试', recommendations: [], weakAreas: ['openingUnderstanding', 'positionalJudgement', 'tacticsRecognition'], strongestArea: 'endgameTechnique' },
    ]
    const plan: WeeklyPlan = {
      dailyTotalMin: 30,
      dailyBlocks: [],
      weeklyAssignments: [],
      adaptiveNotes: [],
      reviewSchedule: { nextCriticalMomentTestAt: '2026-07-17T00:00:00.000Z', drillRefreshAt: '2026-07-21T00:00:00.000Z' },
    }
    for (const report of reports) {
      expect(summarizeWeek(report, plan)).toMatch(/本周训练重点/)
    }
  })
})
