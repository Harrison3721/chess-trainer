import { describe, expect, it } from 'vitest'
import { MockBluetoothAdapter } from './bluetoothAdapter'

function wait(ms = 0) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

describe('MockBluetoothAdapter', () => {
  it('scans and completes a mock handshake', async () => {
    const adapter = new MockBluetoothAdapter([{ id: 'phone-b', name: 'Phone B' }])
    const messages: string[] = []
    adapter.onMessage((msg) => messages.push(msg.type))

    const devices = await adapter.scan()
    await adapter.connect(devices[0].id)
    await wait()

    expect(devices).toEqual([{ id: 'phone-b', name: 'Phone B' }])
    expect(messages).toEqual(['hello', 'welcome'])
  })

  it('echoes ping as pong and forwards moves', async () => {
    const adapter = new MockBluetoothAdapter()
    const messages: string[] = []
    adapter.onMessage((msg) => messages.push(msg.type))

    const [device] = await adapter.scan()
    await adapter.connect(device.id)
    await adapter.send({ type: 'ping', ts: 7 })
    await adapter.send({ type: 'move', san: 'e4', fen: 'fen', plies: 1 })
    await wait()

    expect(messages).toContain('pong')
    expect(messages).toContain('move')
  })
})
