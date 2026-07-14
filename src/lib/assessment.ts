import {
  endgameScenarios,
  metricLabels,
  openingQuestions,
  playPresets,
  positionalQuestions,
  tacticPuzzles,
  calculationQuestions,
} from '../data/course'
import type { AssessmentPayload, AssessmentReport, MetricKey, MetricScore } from '../types'

const baseMetricScore: Record<MetricKey, number> = {
  tacticsRecognition: 50,
  calculationAccuracy: 50,
  openingUnderstanding: 50,
  endgameTechnique: 50,
  positionalJudgement: 50,
  defense: 50,
  timeManagement: 50,
  pieceSafety: 50,
}

function clamp(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function buildSummary(key: MetricKey, score: number) {
  if (score >= 75) {
    return `${metricLabels[key]}较稳定，可以转向更高难度实战。`
  }
  if (score >= 55) {
    return `${metricLabels[key]}有基础，但还不够自动化。`
  }
  return `${metricLabels[key]}明显偏弱，适合下周优先补课。`
}

export function buildAssessmentReport(payload: AssessmentPayload): AssessmentReport {
  const scores = { ...baseMetricScore }

  const puzzleMap = new Map(tacticPuzzles.map((item) => [item.id, item]))
  for (const attempt of payload.puzzleAttempts) {
    const puzzle = puzzleMap.get(attempt.puzzleId)
    if (!puzzle) {
      continue
    }
    const delta = attempt.correct ? 10 : -8
    scores[puzzle.metricFocus] += delta
    scores.calculationAccuracy += attempt.correct && attempt.elapsedSec <= puzzle.idealTimeSec ? 5 : -3
    scores.timeManagement += attempt.elapsedSec <= puzzle.idealTimeSec * 1.4 ? 4 : -5
    if (attempt.usedHint) {
      scores[puzzle.metricFocus] -= 4
    }
    if (attempt.missedCounterplay) {
      scores.defense -= 6
    }
  }

  const quizMap = new Map(
    [...openingQuestions, ...calculationQuestions, ...positionalQuestions].map((item) => [item.id, item]),
  )
  for (const attempt of payload.quizAttempts) {
    const question = quizMap.get(attempt.questionId)
    if (!question) {
      continue
    }
    scores[question.metricFocus] += attempt.correct ? 9 : -7
    scores.timeManagement += attempt.elapsedSec <= 35 ? 3 : -3
  }

  const scenarioMap = new Map(endgameScenarios.map((item) => [item.id, item]))
  for (const attempt of payload.endgameAttempts) {
    const scenario = scenarioMap.get(attempt.scenarioId)
    if (!scenario) {
      continue
    }
    scores.endgameTechnique += attempt.outcome === 'win' ? 14 : attempt.outcome === 'draw' ? 1 : -15
    scores.calculationAccuracy += attempt.movesUsed <= scenario.moveBudget ? 4 : -4
    scores.timeManagement += attempt.elapsedSec <= scenario.moveBudget * 8 ? 3 : -3
    if (attempt.forcedDraw) {
      scores.endgameTechnique += 4
      scores.defense += 3
    }
    if (attempt.fromWinningToDraw) {
      scores.endgameTechnique -= 8
      scores.calculationAccuracy -= 4
    }
  }

  for (const attempt of payload.openingAttempts ?? []) {
    if (attempt.correct || attempt.classification === 'transposesToGoodLine') {
      scores.openingUnderstanding += 8
    } else if (attempt.classification === 'principledRecovery') {
      scores.openingUnderstanding += 2
      scores.calculationAccuracy += 1
    } else if (attempt.classification === 'offBookPlayable') {
      scores.openingUnderstanding -= 3
    } else {
      scores.openingUnderstanding -= 11
      scores.pieceSafety -= 3
    }
    scores.timeManagement += attempt.elapsedSec <= 45 ? 2 : -2
  }

  const presetMap = new Map(playPresets.map((item) => [item.id, item]))
  for (const playTest of payload.playTests) {
    const preset = presetMap.get(playTest.presetId)
    if (!preset) {
      continue
    }
    scores.defense += playTest.outcome === 'loss' ? -5 : 4
    scores.timeManagement += playTest.elapsedSec <= preset.moveBudget * 25 ? 5 : -5

    for (const audit of playTest.audits) {
      if (audit.issue === 'blunder') {
        scores[audit.issueType] -= 12
      } else if (audit.issue === 'mistake') {
        scores[audit.issueType] -= 5
      } else if (audit.issue === 'inaccuracy') {
        scores[audit.issueType] -= 2
      } else {
        scores.calculationAccuracy += 1
      }
    }
  }

  if ((payload.preCheckFailures ?? 0) > 5) {
    scores.pieceSafety -= 12
  }

  if (payload.hungPieceAccuracy !== undefined && payload.hungPieceAccuracy < 0.5) {
    scores.pieceSafety -= 20
  }

  if ((payload.timeouts ?? 0) > 3) {
    scores.timeManagement -= 14
  }

  const metrics = (Object.keys(scores) as MetricKey[]).map(
    (key) =>
      ({
        key,
        label: metricLabels[key],
        score: clamp(scores[key]),
        summary: buildSummary(key, clamp(scores[key])),
      }) satisfies MetricScore,
  )

  metrics.sort((a, b) => b.score - a.score)
  const strongestArea = metrics[0].key
  const weakAreas = metrics
    .slice()
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((metric) => metric.key)

  const headline =
    weakAreas.includes('endgameTechnique') || weakAreas.includes('pieceSafety')
      ? '你的开局与基础思路还可以，但残局技术和漏子检查是最明显的瓶颈。'
      : '整体结构还不错，下一步重点是把优势转化和实战稳定性做得更自动化。'

  const recommendations = weakAreas.map((metric) => {
    if (metric === 'pieceSafety') {
      return '未来两周把“走前安全检查”变成固定动作：先看将军、吃子、被攻击子。'
    }
    if (metric === 'endgameTechnique') {
      return '减少背开局时间，把基础残局和优势兑现训练加入每日必做。'
    }
    if (metric === 'calculationAccuracy') {
      return '每步至少列两个候选着，并强制计算对方最佳回应。'
    }
    if (metric === 'defense') {
      return '增加防守题和劣势局面练习，优先训练限制对手进攻资源。'
    }
    if (metric === 'timeManagement') {
      return '增加限时决策训练，建立“关键局面多想、平稳局面快走”的节奏。'
    }
    if (metric === 'openingUnderstanding') {
      return '先巩固个人开局库的目的与兵形，再补理论分支。'
    }
    if (metric === 'positionalJudgement') {
      return '多做“最差棋子、弱兵、开放线”类判断题，把计划语言建立起来。'
    }
    return '把战术题从单一主题改成混合题型，避免只会在“知道有战术”的情况下找手段。'
  })

  return {
    metrics,
    headline,
    recommendations,
    weakAreas,
    strongestArea,
  }
}
