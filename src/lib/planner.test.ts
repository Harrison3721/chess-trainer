import { describe, expect, it } from 'vitest'
import { buildWeeklyPlan, shouldPromptCriticalMomentRetest } from './planner'

describe('buildWeeklyPlan', () => {
  it('prioritizes the weakest areas in daily blocks', () => {
    const plan = buildWeeklyPlan({
      metrics: [],
      headline: '',
      recommendations: [],
      weakAreas: ['pieceSafety', 'endgameTechnique', 'calculationAccuracy'],
      strongestArea: 'openingUnderstanding',
    })

    expect(plan.dailyBlocks[0].focus).toBe('pieceSafety')
    expect(plan.dailyBlocks.some((block) => block.focus === 'endgameTechnique')).toBe(true)
    expect(plan.dailyTotalMin).toBeGreaterThan(20)
  })

  it('adds an openingTraining block when opening understanding is weak', () => {
    const plan = buildWeeklyPlan({
      metrics: [],
      headline: '',
      recommendations: [],
      weakAreas: ['openingUnderstanding', 'calculationAccuracy', 'defense'],
      strongestArea: 'endgameTechnique',
    })

    expect(plan.dailyBlocks.some((block) => block.focus === 'openingUnderstanding' && block.activity.includes('openingTraining'))).toBe(true)
    expect(plan.adaptiveNotes.some((note) => note.includes('openingTraining'))).toBe(true)
  })

  it('adds review schedule dates', () => {
    const plan = buildWeeklyPlan({
      metrics: [],
      headline: '',
      recommendations: [],
      weakAreas: ['pieceSafety', 'endgameTechnique', 'calculationAccuracy'],
      strongestArea: 'openingUnderstanding',
    })

    expect(plan.reviewSchedule.nextCriticalMomentTestAt).toMatch(/T/)
    expect(plan.reviewSchedule.drillRefreshAt).toMatch(/T/)
  })

  it('prompts critical moment retest after more than three days', () => {
    const now = new Date('2026-07-14T12:00:00.000Z')
    expect(shouldPromptCriticalMomentRetest('2026-07-10T11:59:00.000Z', now)).toBe(true)
    expect(shouldPromptCriticalMomentRetest('2026-07-12T12:00:00.000Z', now)).toBe(false)
  })
})
