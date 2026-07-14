import { useMemo, useState } from 'react'
import type { PieceSafetyInfo, ThreatAnalysis, ThreatKind } from '../lib/safetyCheck'
import { threatLabel } from '../lib/safetyCheck'

interface PreMoveCheckProps {
  threat: ThreatAnalysis
  hangingPieces: PieceSafetyInfo[]
  onPass: () => void
  onFail: (reason: string) => void
}

const threatOptions: ThreatKind[] = ['check', 'capture', 'tactic', 'none']

export function PreMoveCheck({ threat, hangingPieces, onPass, onFail }: PreMoveCheckProps) {
  const [threatAnswer, setThreatAnswer] = useState<ThreatKind | ''>('')
  const [countAnswer, setCountAnswer] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const hangingText = useMemo(
    () => hangingPieces.map((item) => `${item.square}${item.piece}`).join('、') || '无',
    [hangingPieces],
  )

  function submit() {
    if (threatAnswer !== threat.kind) {
      const reason = `正确答案是 ${threat.label}。${threat.explanation}`
      setError(reason)
      onFail(reason)
      return
    }

    const parsed = Number.parseInt(countAnswer, 10)
    if (!Number.isFinite(parsed) || Math.abs(parsed - hangingPieces.length) > 1) {
      const reason = `无保护子实际是 ${hangingPieces.length} 个：${hangingText}`
      setError(reason)
      onFail(reason)
      return
    }

    if (!confirmed) {
      const reason = '请先勾选“我已检查”。'
      setError(reason)
      onFail(reason)
      return
    }

    onPass()
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="pre-move-modal" role="dialog" aria-label="走棋前检查">
        <h3>走棋前检查</h3>
        <fieldset>
          <legend>对方上一手威胁什么？</legend>
          <div className="option-list compact">
            {threatOptions.map((kind) => (
              <label key={kind} className="check-row">
                <input
                  type="radio"
                  name="threat"
                  value={kind}
                  checked={threatAnswer === kind}
                  onChange={() => setThreatAnswer(kind)}
                />
                <span>{threatLabel(kind)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="field-row">
          <span>我看到了至少 X 个无保护子</span>
          <input
            aria-label="无保护子数量"
            type="number"
            min="0"
            value={countAnswer}
            onChange={(event) => setCountAnswer(event.target.value)}
          />
        </label>

        <label className="check-row">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>我已检查</span>
        </label>

        {error && <p className="move-error">{error}</p>}
        <div className="inline-actions">
          <button type="button" className="primary" onClick={submit}>
            确认落子
          </button>
        </div>
      </div>
    </div>
  )
}
