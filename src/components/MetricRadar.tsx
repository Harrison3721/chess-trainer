import { metricLabels } from '../data/course'
import type { MetricScore } from '../types'

interface MetricRadarProps {
  metrics: MetricScore[]
}

export function MetricRadar({ metrics }: MetricRadarProps) {
  const ordered = Object.entries(metricLabels).map(([key, label]) => ({
    key,
    label,
    score: metrics.find((metric) => metric.key === key)?.score ?? 0,
  }))

  const size = 320
  const center = size / 2
  const radius = 110
  const polygon = ordered
    .map((metric, index) => {
      const angle = (Math.PI * 2 * index) / ordered.length - Math.PI / 2
      const r = (metric.score / 100) * radius
      const x = center + Math.cos(angle) * r
      const y = center + Math.sin(angle) * r
      return `${x},${y}`
    })
    .join(' ')

  return (
    <div className="radar-shell">
      <svg viewBox={`0 0 ${size} ${size}`} className="radar-chart" role="img" aria-label="能力雷达图">
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const points = ordered
            .map((_, index) => {
              const angle = (Math.PI * 2 * index) / ordered.length - Math.PI / 2
              const x = center + Math.cos(angle) * radius * ratio
              const y = center + Math.sin(angle) * radius * ratio
              return `${x},${y}`
            })
            .join(' ')
          return <polygon key={ratio} points={points} className="radar-ring" />
        })}

        {ordered.map((_, index) => {
          const angle = (Math.PI * 2 * index) / ordered.length - Math.PI / 2
          const x = center + Math.cos(angle) * radius
          const y = center + Math.sin(angle) * radius
          return <line key={index} x1={center} y1={center} x2={x} y2={y} className="radar-axis" />
        })}

        <polygon points={polygon} className="radar-value" />

        {ordered.map((metric, index) => {
          const angle = (Math.PI * 2 * index) / ordered.length - Math.PI / 2
          const x = center + Math.cos(angle) * (radius + 28)
          const y = center + Math.sin(angle) * (radius + 28)
          return (
            <text key={metric.key} x={x} y={y} textAnchor="middle" className="radar-label">
              {metric.label}
            </text>
          )
        })}
      </svg>
      <div className="score-list">
        {ordered.map((metric) => (
          <div key={metric.key} className="score-chip">
            <span>{metric.label}</span>
            <strong>{metric.score}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}
