export type PlayerColor = 'white' | 'black'

export interface PassPlayMove {
  san: string
  fen: string
  from?: string
  to?: string
  color?: PlayerColor
}

export interface PassPlayPgn {
  format: 'chess-coach-passplay-json'
  version: 1
  savedAt: string
  moves: PassPlayMove[]
}

export function swapOrientation(current: PlayerColor): PlayerColor {
  return current === 'white' ? 'black' : 'white'
}

export function serializePassPlay(moves: PassPlayMove[]) {
  const payload: PassPlayPgn = {
    format: 'chess-coach-passplay-json',
    version: 1,
    savedAt: new Date().toISOString(),
    moves,
  }
  return JSON.stringify(payload)
}

export function deserializePassPlay(value: string): PassPlayPgn {
  const parsed = JSON.parse(value) as Partial<PassPlayPgn>
  if (
    parsed.format !== 'chess-coach-passplay-json' ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.moves) ||
    typeof parsed.savedAt !== 'string'
  ) {
    throw new Error('Invalid pass-and-play PGN payload')
  }
  return parsed as PassPlayPgn
}
