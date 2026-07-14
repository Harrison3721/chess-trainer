import { metricLabels } from '../data/course'
import type {
  AssessmentReport,
  EndgameAttempt,
  EndgameScenario,
  GameAudit,
  PuzzleAttempt,
  TacticPuzzle,
  WeeklyPlan,
} from '../types'

function issueLabel(issue: GameAudit['issue']) {
  if (issue === 'blunder') return '严重失误'
  if (issue === 'mistake') return '错误'
  if (issue === 'inaccuracy') return '小疑问'
  return '可接受'
}

export function summarizePuzzleResult(attempt: PuzzleAttempt, puzzle: TacticPuzzle): string {
  if (attempt.correct) {
    const hintText = attempt.usedHint ? '这题借助提示完成，说明主题已经能识别，但还没有完全自动化。' : '这题第一反应正确，战术图形已经比较清楚。'
    const timeText = attempt.elapsedSec > puzzle.idealTimeSec ? '用时偏长，下次要更快锁定强制手。' : '用时控制不错。'
    return `这道${puzzle.category}你做对了。${hintText}${timeText} 核心是${puzzle.explanation}`
  }

  const timeoutText = attempt.timeout ? '这次主要问题是超时，' : '这次主要问题是候选着判断不准，'
  const missText = attempt.missedCounterplay ? '还漏看了对方的反击资源。' : '但你没有明显忽视对方威胁。'
  return `${timeoutText}${missText} 这题属于${puzzle.category}，最佳手是 ${puzzle.solution}，训练重点是先看将军、吃子、威胁（forcing moves）。`
}

export function summarizeEndgameRun(attempt: EndgameAttempt, scenario: EndgameScenario): string {
  const goal = scenario.goal.includes('守和') ? '守和' : '赢棋'
  if (attempt.outcome === 'win') {
    return `这盘残局你用 ${attempt.movesUsed} 步完成目标，${goal}方向正确。后续重点是把关键技术动作下得更稳定，不要在转换阶段给对手机会。`
  }
  if (attempt.outcome === 'draw') {
    return attempt.fromWinningToDraw
      ? `这盘从赢棋转成和棋，问题在优势兑现。你需要复盘哪一步放走了逼胜路线，尤其注意王的位置和通路兵（passed pawn）。`
      : `这盘下成和棋，若原目标是守和就是合格；若目标是赢棋，说明最后的技术转换还不够清楚。`
  }
  return `这盘残局没有完成${goal}目标，用了 ${attempt.movesUsed} 步后局面失控。优先复盘最早偏离计划的一步，再练同类基础残局。`
}

export function summarizeGameAudits(audits: GameAudit[]): string {
  const serious = audits
    .filter((audit) => audit.issue !== 'ok')
    .sort((a, b) => b.bestScore - b.playedScore - (a.bestScore - a.playedScore))
    .slice(0, 2)

  if (serious.length === 0) {
    return '这盘没有明显结构性失误，主要目标是保持走前检查节奏，把优势局面继续下到技术胜。'
  }

  const detail = serious
    .map((audit) => `第 ${audit.moveNumber} 手 ${audit.san} 是${issueLabel(audit.issue)}，更好的方向是 ${audit.bestMove}，问题集中在${metricLabels[audit.issueType]}。`)
    .join('')
  return `${detail} 复盘时先从最早的严重失误开始，不要只看最后输棋的一步。`
}

export function summarizeWeek(report: AssessmentReport, plan: WeeklyPlan): string {
  const weakest = report.weakAreas.map((area) => metricLabels[area]).join('、')
  return `本周训练重点是${weakest}。每天约 ${plan.dailyTotalMin} 分钟，先复盘错题，再做专项训练，最后用实战检验。下一次关键局面复测安排在 ${plan.reviewSchedule.nextCriticalMomentTestAt.slice(0, 10)}。`
}
