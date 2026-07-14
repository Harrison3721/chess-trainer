import { describe, expect, it } from 'vitest'
import { buildAssessmentDrillSuggestions, buildDrillSuggestions, summarizeAudits } from './diagnostics'

const audits = [
  {
    moveNumber: 7,
    san: 'Bxh7+',
    beforeFen: 'a',
    afterFen: 'b',
    bestMove: 'Re1',
    playedScore: -60,
    bestScore: 90,
    issue: 'mistake' as const,
    issueType: 'defense' as const,
    explanation: 'missed defense',
    elapsedMs: 5000,
  },
  {
    moveNumber: 8,
    san: 'Qe2',
    beforeFen: 'b',
    afterFen: 'c',
    bestMove: 'Qd2',
    playedScore: -150,
    bestScore: 30,
    issue: 'blunder' as const,
    issueType: 'pieceSafety' as const,
    explanation: 'hung a piece',
    elapsedMs: 3000,
  },
]

describe('diagnostics helpers', () => {
  it('finds the hottest weakness clusters', () => {
    const summary = summarizeAudits(audits)
    expect(summary.hotSpots[0]).toBe('pieceSafety')
  })

  it('builds drill suggestions for repeated issues', () => {
    const drills = buildDrillSuggestions(audits)
    expect(drills[0].title).toContain('无保护子')
  })

  it('builds drill suggestions directly from assessment weak areas', () => {
    const drills = buildAssessmentDrillSuggestions({
      metrics: [],
      headline: '',
      recommendations: [],
      weakAreas: ['openingUnderstanding', 'endgameTechnique', 'defense'],
      strongestArea: 'tacticsRecognition',
    })

    expect(drills).toHaveLength(3)
    expect(drills[0].title).toContain('开局')
    expect(drills[1].title).toContain('残局')
  })
})
