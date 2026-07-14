import { metricLabels } from '../data/course'
import type { AssessmentReport, DrillSuggestion, GameAudit, MetricKey } from '../types'

const drillTemplates: Record<MetricKey, string> = {
  tacticsRecognition: 'mixed-tactics',
  calculationAccuracy: 'candidate-lines',
  openingUnderstanding: 'opening-purpose',
  endgameTechnique: 'technical-endgame',
  positionalJudgement: 'plan-selection',
  defense: 'threat-defense',
  timeManagement: 'timed-checklist',
  pieceSafety: 'hanging-piece-scan',
}

export function summarizeAudits(audits: GameAudit[]) {
  const counts: Record<MetricKey, number> = {
    tacticsRecognition: 0,
    calculationAccuracy: 0,
    openingUnderstanding: 0,
    endgameTechnique: 0,
    positionalJudgement: 0,
    defense: 0,
    timeManagement: 0,
    pieceSafety: 0,
  }

  for (const audit of audits) {
    if (audit.issue !== 'ok') {
      counts[audit.issueType] += audit.issue === 'blunder' ? 3 : audit.issue === 'mistake' ? 2 : 1
    }
  }

  const hotSpots = (Object.keys(counts) as MetricKey[])
    .filter((key) => counts[key] > 0)
    .sort((a, b) => counts[b] - counts[a])

  return {
    counts,
    hotSpots,
    summary:
      hotSpots.length === 0
        ? '这盘没有出现明显的结构性错误。'
        : `这盘最集中的问题是${hotSpots
            .slice(0, 2)
            .map((item) => metricLabels[item])
            .join('和')}。`,
  }
}

export function buildDrillSuggestions(
  audits: GameAudit[],
  options: { timed?: boolean; weakAreas?: MetricKey[] } = {},
): DrillSuggestion[] {
  const { hotSpots } = summarizeAudits(audits)
  const spots = [...new Set([...hotSpots, ...(options.weakAreas ?? [])])].slice(0, 3)
  return spots.map((spot) => {
    if (spot === 'pieceSafety') {
      return {
        title: '无保护子排查',
        focus: spot,
        reason: '你的实战失误里，多次出现没先检查被攻击棋子的情况。',
        template: drillTemplates[spot],
        timed: options.timed ?? false,
      }
    }
    if (spot === 'defense') {
      return {
        title: '对手威胁识别',
        focus: spot,
        reason: '需要先回答“对方上一手威胁什么”，再决定自己的计划。',
        template: drillTemplates[spot],
        timed: options.timed ?? false,
      }
    }
    if (spot === 'timeManagement') {
      return {
        title: '限时决策训练',
        focus: spot,
        reason: '你的失误和过快落子有明显相关性。',
        template: drillTemplates[spot],
        timed: true,
      }
    }
    return {
      title: `${metricLabels[spot]}强化`,
      focus: spot,
      reason: `这盘在${metricLabels[spot]}上暴露出重复失误，适合立即出专项题巩固。`,
      template: drillTemplates[spot],
      timed: options.timed ?? spot === 'calculationAccuracy',
    }
  })
}

export function buildAssessmentDrillSuggestions(report: AssessmentReport): DrillSuggestion[] {
  return report.weakAreas.map((spot) => {
    if (spot === 'tacticsRecognition') {
      return {
        title: '混合战术闯关',
        focus: spot,
        reason: '战术识别偏弱时，优先混合练习将杀、捉双、牵制和中间着，避免只会做单主题题。',
        template: drillTemplates[spot],
        timed: false,
      }
    }
    if (spot === 'calculationAccuracy') {
      return {
        title: '候选着三步计算',
        focus: spot,
        reason: '每题强制写下两个候选着、对手最佳回应和变化结束评估，减少单线漏算。',
        template: drillTemplates[spot],
        timed: true,
      }
    }
    if (spot === 'openingUnderstanding') {
      return {
        title: '开局目的复述',
        focus: spot,
        reason: '不要只背招法，训练每个开局分支背后的中心、发展、王安全和典型兵形。',
        template: drillTemplates[spot],
        timed: false,
      }
    }
    if (spot === 'endgameTechnique') {
      return {
        title: '基础残局兑现',
        focus: spot,
        reason: '从王兵、后王、车王和车兵残局开始，把赢棋技术练到能稳定完成。',
        template: drillTemplates[spot],
        timed: false,
      }
    }
    if (spot === 'positionalJudgement') {
      return {
        title: '计划选择训练',
        focus: spot,
        reason: '围绕最差棋子、弱格、开放线和换子决策建立中局计划语言。',
        template: drillTemplates[spot],
        timed: false,
      }
    }
    if (spot === 'defense') {
      return {
        title: '唯一防守题',
        focus: spot,
        reason: '每步先回答“对方威胁什么”，训练找防守资源、交换资源和反击资源。',
        template: drillTemplates[spot],
        timed: false,
      }
    }
    if (spot === 'timeManagement') {
      return {
        title: '30 秒走前清单',
        focus: spot,
        reason: '用固定时限训练将军、吃子、威胁、无保护子检查，避免过快或过慢。',
        template: drillTemplates[spot],
        timed: true,
      }
    }
    return {
      title: '无保护子雷达',
      focus: spot,
      reason: '每个局面先标出双方无保护子，再决定是否能战术打击或需要先补防。',
      template: drillTemplates[spot],
      timed: false,
    }
  })
}
