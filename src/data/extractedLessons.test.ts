import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import type { MetricKey } from '../types'
import { demoGamePgn } from './demoGame'
import { extractedLessons } from './extractedLessons'

const legalMetricKeys = new Set<MetricKey>([
  'tacticsRecognition',
  'calculationAccuracy',
  'openingUnderstanding',
  'endgameTechnique',
  'positionalJudgement',
  'defense',
  'timeManagement',
  'pieceSafety',
])

const expectedMetricByLesson: Record<number, MetricKey> = {
  1: 'openingUnderstanding',
  2: 'tacticsRecognition',
  3: 'tacticsRecognition',
  4: 'tacticsRecognition',
  5: 'pieceSafety',
  6: 'tacticsRecognition',
  7: 'openingUnderstanding',
  8: 'openingUnderstanding',
  9: 'defense',
  10: 'defense',
  11: 'positionalJudgement',
  12: 'openingUnderstanding',
  13: 'openingUnderstanding',
  14: 'tacticsRecognition',
  15: 'openingUnderstanding',
  16: 'positionalJudgement',
  17: 'endgameTechnique',
  18: 'tacticsRecognition',
}

describe('extractedLessons', () => {
  it('contains all 18 parsed lesson plans', () => {
    expect(extractedLessons).toHaveLength(18)
    expect(new Set(extractedLessons.map((lesson) => lesson.lessonNumber)).size).toBe(extractedLessons.length)

    for (const lesson of extractedLessons) {
      expect(lesson.title).toBeTruthy()
      expect(lesson.objectives.length).toBeGreaterThan(0)
      expect(lesson.process).toBeTruthy()
      expect(lesson.reflection).toBeTruthy()
      expect(lesson.sourceRef).toBe(`教案·第${lesson.lessonNumber}课`)
      expect(legalMetricKeys.has(lesson.relatedMetricFocus as MetricKey)).toBe(true)
    }
  })

  it('keeps lesson numbers in teaching order', () => {
    expect(extractedLessons.map((lesson) => lesson.lessonNumber)).toEqual(
      Array.from({ length: extractedLessons.length }, (_, index) => index + 1),
    )
  })

  it('keeps the parsed titles from the source lesson plan', () => {
    expect(extractedLessons.map((lesson) => lesson.title)).toEqual([
      '认识棋盘和棋子',
      '认识车的走法',
      '认识象的走法',
      '认识后的走法',
      '认识王的走法',
      '认识马的走法',
      '认识兵的走法',
      '王车易位',
      '将军与应将',
      '无力可胜与长将和棋',
      '棋子的实力价值',
      '棋谱记录法（1）',
      '棋谱记录法（2）',
      '杀王的练习',
      '开局原理',
      '开局之后',
      '利用子力优势',
      '俱乐部展示排演',
    ])
  })

  it('maps each lesson to the requested metric focus', () => {
    for (const lesson of extractedLessons) {
      expect(lesson.relatedMetricFocus).toBe(expectedMetricByLesson[lesson.lessonNumber])
    }
  })

  it('extracts key terms for classroom filtering', () => {
    for (const lesson of extractedLessons) {
      expect(lesson.keyTerms?.length).toBeGreaterThan(0)
    }

    expect(extractedLessons[7].keyTerms).toContain('王车易位')
    expect(extractedLessons[8].keyTerms).toContain('将军')
    expect(extractedLessons[14].keyTerms).toContain('开局原理')
  })

  it('keeps source references stable and compact', () => {
    expect(extractedLessons.map((lesson) => lesson.sourceRef)).toEqual(
      Array.from({ length: 18 }, (_, index) => `教案·第${index + 1}课`),
    )
  })

  it('retains full teaching process and reflection text', () => {
    expect(extractedLessons[0].process).toContain('棋盘与棋子')
    expect(extractedLessons[8].process).toContain('应将')
    expect(extractedLessons[17].process).toContain('Ra4#')
    expect(extractedLessons[17].reflection).toContain('良好的效果')
  })

  it('loads the demonstration PGN and finishes as a white checkmate win', () => {
    const chess = new Chess()
    chess.loadPgn(demoGamePgn)

    expect(chess.history()).toHaveLength(41)
    expect(chess.history().at(-1)).toBe('Ra4#')
    expect(chess.isCheckmate()).toBe(true)
    expect(chess.turn()).toBe('b')
  })

  it('stores the demo game result as a white win', () => {
    expect(demoGamePgn.endsWith('1-0')).toBe(true)
  })
})
