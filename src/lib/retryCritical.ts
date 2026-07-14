import type { GameAudit } from '../types'

export function findFirstBlunder(audits: GameAudit[]) {
  return audits.find((audit) => audit.issue === 'blunder') ?? null
}
