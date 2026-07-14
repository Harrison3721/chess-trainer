import { describe, expect, it } from 'vitest'
import { buildAssessmentReport } from './assessment'

describe('buildAssessmentReport', () => {
  it('highlights weak endgame and piece safety when results are poor', () => {
    const report = buildAssessmentReport({
      puzzleAttempts: [
        {
          puzzleId: 'mate-1',
          correct: false,
          elapsedSec: 45,
          usedHint: true,
          firstMoveCorrect: false,
          missedCounterplay: true,
          foundAlternative: false,
        },
      ],
      quizAttempts: [
        { questionId: 'opening-center', correct: true, elapsedSec: 18 },
        { questionId: 'calc-intermezzo', correct: false, elapsedSec: 42 },
      ],
      endgameAttempts: [{ scenarioId: 'r-v-k', outcome: 'loss', elapsedSec: 180, movesUsed: 32 }],
      playTests: [
        {
          presetId: 'slow',
          outcome: 'loss',
          elapsedSec: 400,
          audits: [
            {
              moveNumber: 5,
              san: 'Qh5',
              beforeFen: 'start',
              afterFen: 'start',
              bestMove: 'Nf3',
              playedScore: -120,
              bestScore: 80,
              issue: 'blunder',
              issueType: 'pieceSafety',
              explanation: 'queen hanging',
              elapsedMs: 2000,
            },
          ],
        },
      ],
    })

    expect(report.weakAreas).toContain('endgameTechnique')
    expect(report.recommendations.length).toBeGreaterThanOrEqual(3)
    expect(report.headline).toContain('残局')
  })

  it('lowers opening understanding from poor opening attempts', () => {
    const report = buildAssessmentReport({
      puzzleAttempts: [],
      quizAttempts: [],
      endgameAttempts: [],
      openingAttempts: [
        {
          repertoireId: 'italian-white',
          mode: 'variation',
          nodeId: 'italian-white-1',
          moveSan: 'Qh5',
          correct: false,
          classification: 'badMove',
          elapsedSec: 12,
        },
        {
          repertoireId: 'italian-white',
          mode: 'quiz',
          nodeId: 'italian-white-2',
          moveSan: 'Nc3',
          correct: false,
          classification: 'offBookPlayable',
          elapsedSec: 20,
        },
      ],
      playTests: [],
    })

    const opening = report.metrics.find((metric) => metric.key === 'openingUnderstanding')
    expect(opening?.score).toBeLessThan(50)
    expect(report.weakAreas).toContain('openingUnderstanding')
  })
})
