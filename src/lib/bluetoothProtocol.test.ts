import { describe, expect, it } from 'vitest'
import { createGameStateStream, decode, encode, type BTPMessage } from './bluetoothProtocol'

describe('bluetoothProtocol', () => {
  it('round trips a single message', () => {
    const msg: BTPMessage = { type: 'hello', deviceName: 'Phone A', sessionId: 'room-1' }
    expect(decode(encode(msg))).toEqual([msg])
  })

  it('decodes multiple framed messages', () => {
    const messages: BTPMessage[] = [
      { type: 'ping', ts: 12 },
      { type: 'pong', ts: 12 },
      { type: 'chat', text: 'ready' },
    ]
    expect(decode(encode(messages))).toEqual(messages)
  })

  it('drops corrupted messages', () => {
    const broken = new TextEncoder().encode('20\u0001{"type":"ping"')
    expect(decode(broken)).toEqual([])
  })

  it('rejects oversized messages', () => {
    expect(() => encode({ type: 'chat', text: 'x'.repeat(70 * 1024) })).toThrow(/large/)
  })

  it('supports ping pong loopback payloads', () => {
    const ping: BTPMessage = { type: 'ping', ts: Date.now() }
    const [decoded] = decode(encode(ping))
    expect(decoded).toEqual(ping)
    expect(decode(encode({ type: 'pong', ts: ping.ts }))).toEqual([{ type: 'pong', ts: ping.ts }])
  })

  it('creates replay move messages from move history', () => {
    expect(createGameStateStream([{ san: 'e4', fen: 'fen-1' }, { san: 'e5', fen: 'fen-2' }])).toEqual([
      { type: 'move', san: 'e4', fen: 'fen-1', plies: 1 },
      { type: 'move', san: 'e5', fen: 'fen-2', plies: 2 },
    ])
  })
})
