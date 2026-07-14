import { metricLabels } from '../data/course'
import type { AssessmentReport, DailyPlanBlock, MetricKey, WeeklyPlan } from '../types'

const templates: Record<MetricKey, Omit<DailyPlanBlock, 'focus'>> = {
  tacticsRecognition: {
    label: '专项战术',
    durationMin: 8,
    activity: '做混合战术题，并加入少量“无战术陷阱题”防止强行进攻。',
  },
  calculationAccuracy: {
    label: '关键局面计算',
    durationMin: 5,
    activity: '候选着训练，强制写出对方最佳回应和变化结束评估。',
  },
  openingUnderstanding: {
    label: '开局训练',
    durationMin: 5,
    activity: '复习个人开局库的目的、典型兵形和离库计划。',
  },
  endgameTechnique: {
    label: '残局实战',
    durationMin: 7,
    activity: '从标准残局局面一直下到结束，重点看优势兑现与守和技巧。',
  },
  positionalJudgement: {
    label: '位置判断',
    durationMin: 5,
    activity: '训练最差棋子、弱兵、开放线和换子决策。',
  },
  defense: {
    label: '防守训练',
    durationMin: 6,
    activity: '做防守题和劣势局面实战，优先找对手最强威胁。',
  },
  timeManagement: {
    label: '限时决策',
    durationMin: 4,
    activity: '在短时限下完成走前检查，避免快走漏算。',
  },
  pieceSafety: {
    label: '漏子检查',
    durationMin: 5,
    activity: '每步固定检查无保护子、对方将军和直接战术手段。',
  },
}

export function buildWeeklyPlan(report: AssessmentReport): WeeklyPlan {
  const weakest = report.weakAreas
  const primary = weakest[0]
  const secondary = weakest[1]
  const openingWeak = weakest.includes('openingUnderstanding')

  const dailyBlocks: DailyPlanBlock[] = [
    {
      label: '复习错题',
      durationMin: 5,
      focus: primary,
      activity: '优先回放最近错题和实战失误点，防止同类错误重复出现。',
    },
    { ...templates[primary], focus: primary },
    { ...templates[secondary], focus: secondary },
    {
      label: templates.openingUnderstanding.label,
      durationMin: openingWeak ? 8 : 5,
      focus: 'openingUnderstanding',
      activity: openingWeak
        ? 'openingTraining：按个人开局库复盘错分支，再从临界中局继续实战。'
        : templates.openingUnderstanding.activity,
    },
    { ...templates.calculationAccuracy, focus: 'calculationAccuracy' },
  ]

  const adaptiveNotes = weakest.map((metric) => {
    if (metric === 'pieceSafety') {
      return '你经常漏子，所以软件会增加“走棋前安全检查”和重走提醒。'
    }
    if (metric === 'defense') {
      return '你在防守端容易只看自己的计划，系统会增加对手威胁识别训练。'
    }
    if (metric === 'endgameTechnique') {
      return '优势残局转化不足，系统会提高残局实战比重。'
    }
    if (metric === 'timeManagement') {
      return '时间总是不够，系统会增加限时决策训练并降低单题犹豫时间。'
    }
    if (metric === 'openingUnderstanding') {
      return '开局理解偏弱，系统会自动加入 openingTraining 时段复习个人开局库。'
    }
    return `系统会提高${metricLabels[metric]}相关题目的出现频率。`
  })

  return {
    dailyTotalMin: dailyBlocks.reduce((sum, block) => sum + block.durationMin, 0),
    dailyBlocks,
    weeklyAssignments: ['2 到 3 盘慢棋', '1 次完整复盘', '1 次小测验'],
    adaptiveNotes,
    reviewSchedule: buildReviewSchedule(),
  }
}

export function buildReviewSchedule(now = new Date()): WeeklyPlan['reviewSchedule'] {
  const nextCritical = new Date(now)
  nextCritical.setDate(nextCritical.getDate() + 3)
  const drillRefresh = new Date(now)
  drillRefresh.setDate(drillRefresh.getDate() + 7)
  return {
    nextCriticalMomentTestAt: nextCritical.toISOString(),
    drillRefreshAt: drillRefresh.toISOString(),
  }
}

export function shouldPromptCriticalMomentRetest(
  lastTestAt: string | null | undefined,
  now = new Date(),
) {
  if (!lastTestAt) {
    return false
  }
  const last = new Date(lastTestAt).getTime()
  if (Number.isNaN(last)) {
    return false
  }
  return now.getTime() - last > 3 * 24 * 60 * 60 * 1000
}
