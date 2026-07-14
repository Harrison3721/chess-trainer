import { Chess } from 'chess.js'
import type { SanMove } from '../types'

export type PgnResult = '1-0' | '0-1' | '1/2-1/2' | '*'

const validResults = new Set<PgnResult>(['1-0', '0-1', '1/2-1/2', '*'])

function normalizeHeaderValue(value: unknown) {
  return typeof value === 'string' ? value : ''
}

export function parsePgn(text: string): { moves: SanMove[]; headers: Record<string, string>; result: PgnResult } {
  const chess = new Chess()
  chess.loadPgn(text)

  const rawHeaders = chess.header()
  const headers = Object.fromEntries(
    Object.entries(rawHeaders)
      .filter(([, value]) => typeof value === 'string' && value !== '')
      .map(([key, value]) => [key, normalizeHeaderValue(value)]),
  )
  const rawResult = normalizeHeaderValue(rawHeaders.Result) || '*'
  const result = validResults.has(rawResult as PgnResult) ? (rawResult as PgnResult) : '*'

  const moves = chess.history({ verbose: true }).map((move, index) => ({
    ply: index + 1,
    moveNumber: Math.floor(index / 2) + 1,
    color: move.color,
    san: move.san,
    from: move.from,
    to: move.to,
    beforeFen: move.before,
    afterFen: move.after,
  }))

  return { moves, headers, result }
}

export function serializePgn(
  moves: SanMove[],
  headers: Record<string, string> = {},
  result: PgnResult = '*',
): string {
  const chess = new Chess()
  for (const [key, value] of Object.entries({ ...headers, Result: result })) {
    if (value) {
      chess.header(key, value)
    }
  }

  for (const move of moves) {
    chess.move(move.san)
  }

  chess.header('Result', result)
  return chess.pgn()
}
