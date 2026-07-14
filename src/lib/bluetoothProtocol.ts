export type BTPMessage =
  | { type: 'hello'; deviceName: string; sessionId: string }
  | { type: 'welcome'; sessionId: string; youAre: 'white' | 'black' }
  | { type: 'move'; san: string; fen: string; plies: number }
  | { type: 'resign'; winner: 'white' | 'black' }
  | { type: 'draw-offer' }
  | { type: 'draw-accept' }
  | { type: 'chat'; text: string }
  | { type: 'ping'; ts: number }
  | { type: 'pong'; ts: number }

export interface ReplayMove {
  san: string
  fen: string
}

const separator = '\u0001'
const maxMessageBytes = 64 * 1024
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSide(value: unknown): value is 'white' | 'black' {
  return value === 'white' || value === 'black'
}

function isValidMessage(value: unknown): value is BTPMessage {
  if (!isRecord(value) || typeof value.type !== 'string') {
    return false
  }

  switch (value.type) {
    case 'hello':
      return typeof value.deviceName === 'string' && typeof value.sessionId === 'string'
    case 'welcome':
      return typeof value.sessionId === 'string' && isSide(value.youAre)
    case 'move':
      return typeof value.san === 'string' && typeof value.fen === 'string' && Number.isInteger(value.plies)
    case 'resign':
      return isSide(value.winner)
    case 'draw-offer':
    case 'draw-accept':
      return true
    case 'chat':
      return typeof value.text === 'string'
    case 'ping':
    case 'pong':
      return typeof value.ts === 'number' && Number.isFinite(value.ts)
    default:
      return false
  }
}

function frame(json: string) {
  return `${encoder.encode(json).byteLength}${separator}${json}`
}

export function encode(msg: BTPMessage | BTPMessage[]): Uint8Array {
  const messages = Array.isArray(msg) ? msg : [msg]
  const payload = messages
    .map((item) => {
      if (!isValidMessage(item)) {
        throw new Error('Invalid bluetooth message')
      }
      const json = JSON.stringify(item)
      if (encoder.encode(json).byteLength > maxMessageBytes) {
        throw new Error('Bluetooth message is too large')
      }
      return frame(json)
    })
    .join('')
  return encoder.encode(payload)
}

export function decode(buffer: Uint8Array): BTPMessage[] {
  if (buffer.byteLength > maxMessageBytes * 16) {
    throw new Error('Bluetooth buffer is too large')
  }

  const messages: BTPMessage[] = []
  let cursor = 0

  while (cursor < buffer.byteLength) {
    const marker = buffer.indexOf(1, cursor)
    if (marker === -1) {
      break
    }

    const length = Number(decoder.decode(buffer.slice(cursor, marker)))
    if (!Number.isInteger(length) || length < 0 || length > maxMessageBytes) {
      break
    }

    const jsonStart = marker + 1
    const jsonEnd = jsonStart + length
    if (jsonEnd > buffer.byteLength) {
      break
    }
    const json = decoder.decode(buffer.slice(jsonStart, jsonEnd))

    try {
      const parsed = JSON.parse(json)
      if (isValidMessage(parsed)) {
        messages.push(parsed)
      }
    } catch {
      break
    }
    cursor = jsonEnd
  }

  return messages
}

export function createGameStateStream(moves: ReplayMove[]): BTPMessage[] {
  return moves.map((move, index) => ({
    type: 'move',
    san: move.san,
    fen: move.fen,
    plies: index + 1,
  }))
}
