import type { BTPMessage } from './bluetoothProtocol'

export interface BluetoothDeviceInfo {
  id: string
  name: string
}

export interface BluetoothAdapter {
  scan(): Promise<BluetoothDeviceInfo[]>
  connect(deviceId: string): Promise<void>
  send(msg: BTPMessage): Promise<void>
  onMessage(cb: (msg: BTPMessage) => void): () => void
  disconnect(): Promise<void>
}

export class MockBluetoothAdapter implements BluetoothAdapter {
  private listeners = new Set<(msg: BTPMessage) => void>()
  private connectedDeviceId: string | null = null
  private readonly sessionId: string
  private readonly devices: BluetoothDeviceInfo[]

  constructor(devices: BluetoothDeviceInfo[] = [{ id: 'mock-peer-1', name: 'Mock 对手手机' }]) {
    this.devices = devices
    this.sessionId = `mock-${Math.random().toString(36).slice(2, 8)}`
  }

  async scan() {
    await delay(80)
    return this.devices
  }

  async connect(deviceId: string) {
    const device = this.devices.find((item) => item.id === deviceId)
    if (!device) {
      throw new Error('Bluetooth device not found')
    }
    await delay(80)
    this.connectedDeviceId = deviceId
    this.emit({ type: 'hello', deviceName: device.name, sessionId: this.sessionId })
    this.emit({ type: 'welcome', sessionId: this.sessionId, youAre: 'white' })
  }

  async send(msg: BTPMessage) {
    if (!this.connectedDeviceId) {
      throw new Error('Bluetooth adapter is not connected')
    }
    await delay(30)
    if (msg.type === 'ping') {
      this.emit({ type: 'pong', ts: msg.ts })
      return
    }
    if (msg.type === 'move') {
      this.emit(msg)
      return
    }
    this.emit(msg)
  }

  onMessage(cb: (msg: BTPMessage) => void) {
    this.listeners.add(cb)
    return () => {
      this.listeners.delete(cb)
    }
  }

  async disconnect() {
    await delay(20)
    this.connectedDeviceId = null
  }

  mockIncoming(msg: BTPMessage) {
    this.emit(msg)
  }

  private emit(msg: BTPMessage) {
    window.setTimeout(() => {
      for (const listener of this.listeners) {
        listener(msg)
      }
    }, 0)
  }
}

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })
}
