interface TimerBarProps {
  remaining: number
  total: number | null
}

export function TimerBar({ remaining, total }: TimerBarProps) {
  if (total === null) {
    return <div className="timer-bar muted">限时：无限制</div>
  }

  const percent = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0
  return (
    <div className="timer-bar" aria-label="倒计时">
      <span>剩余 {remaining} 秒</span>
      <div className="timer-track">
        <div className="timer-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
