import { useEffect, useMemo, useState } from 'react'
import { MockBluetoothAdapter, type BluetoothAdapter, type BluetoothDeviceInfo } from '../lib/bluetoothAdapter'
import type { BTPMessage } from '../lib/bluetoothProtocol'
import { analyzePlayerMove, createChess } from '../lib/engine'
import { serializePassPlay, type PassPlayMove, type PlayerColor } from '../lib/passPlay'
import type { GameAudit, PlayTestResult } from '../types'
import { ChessBoard } from './ChessBoard'

type LobbyMode = 'idle' | 'host' | 'guest'

interface BluetoothLobbyProps {
  adapter?: BluetoothAdapter
  onFallback?: () => void
  onReviewSaved?: (result: PlayTestResult, pgn: string) => void
}

function makeRoomCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

export function BluetoothLobby({ adapter, onFallback, onReviewSaved }: BluetoothLobbyProps) {
  const bt = useMemo(() => adapter ?? new MockBluetoothAdapter(), [adapter])
  const [mode, setMode] = useState<LobbyMode>('idle')
  const [devices, setDevices] = useState<BluetoothDeviceInfo[]>([])
  const [status, setStatus] = useState('请选择联机身份')
  const [connected, setConnected] = useState(false)
  const [roomCode] = useState(makeRoomCode)
  const [fen, setFen] = useState(() => createChess('start').fen())
  const [playerColor, setPlayerColor] = useState<PlayerColor>('white')
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null)
  const [moves, setMoves] = useState<PassPlayMove[]>([])
  const [audits, setAudits] = useState<GameAudit[]>([])

  const chess = useMemo(() => createChess(fen), [fen])
  const localTurn = (chess.turn() === 'w' ? 'white' : 'black') === playerColor

  useEffect(() => {
    return bt.onMessage((msg) => {
      if (msg.type === 'hello') {
        setStatus(`收到 ${msg.deviceName} 握手`)
      }
      if (msg.type === 'welcome') {
        setConnected(true)
        setPlayerColor(msg.youAre)
        setStatus(`已连接房间 ${msg.sessionId}`)
      }
      if (msg.type === 'move') {
        setFen(msg.fen)
        setMoves((items) => [...items, { san: msg.san, fen: msg.fen }])
        setStatus(`收到对方走子 ${msg.san}`)
      }
      if (msg.type === 'resign') {
        setStatus(`${msg.winner === 'white' ? '白方' : '黑方'} 获胜`)
      }
      if (msg.type === 'pong') {
        setStatus('蓝牙回环正常')
      }
    })
  }, [bt])

  async function startHost() {
    setMode('host')
    setStatus('正在模拟扫描设备')
    try {
      setDevices(await bt.scan())
      setStatus('请选择对手设备')
    } catch {
      setStatus('蓝牙不可用，是否回退到本地双人对战？')
    }
  }

  async function connect(deviceId: string) {
    try {
      await bt.connect(deviceId)
    } catch {
      setStatus('蓝牙不可用，是否回退到本地双人对战？')
    }
  }

  function startGuest() {
    setMode('guest')
    setPlayerColor('black')
    setStatus('等待房主握手')
    window.setTimeout(() => {
      setConnected(true)
      setStatus(`房间号 ${roomCode}，已进入对局`)
    }, 120)
  }

  function handleMove(from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') {
    const before = createChess(fen)
    const move = before.move({ from, to, promotion: promotion ?? 'q' })
    if (!move) {
      return false
    }
    const audit = analyzePlayerMove(createChess(fen), move.san, 1, 'solid', 6000)
    const nextMove: BTPMessage = {
      type: 'move',
      san: move.san,
      fen: before.fen(),
      plies: before.history().length,
    }
    setFen(before.fen())
    setLastMove({ from, to })
    setMoves((items) => [...items, { san: move.san, fen: before.fen(), from, to, color: playerColor }])
    if (audit) {
      setAudits((items) => [...items, audit])
    }
    void bt.send(nextMove).catch(() => setStatus('蓝牙不可用，是否回退到本地双人对战？'))
    return true
  }

  function saveBluetoothGame() {
    const pgn = serializePassPlay(moves)
    const result: PlayTestResult = {
      presetId: 'bluetooth',
      outcome: chess.isCheckmate() ? (chess.turn() === 'w' ? 'loss' : 'win') : 'draw',
      elapsedSec: 1,
      audits,
    }
    localStorage.setItem('chess-coach-bluetooth-last-pgn', pgn)
    onReviewSaved?.(result, pgn)
  }

  if (!connected) {
    return (
      <div className="bluetooth-lobby">
        <div className="scenario-pills">
          <button type="button" className={mode === 'host' ? 'pill active' : 'pill'} onClick={startHost}>
            本机作为房主
          </button>
          <button type="button" className={mode === 'guest' ? 'pill active' : 'pill'} onClick={startGuest}>
            本机作为对手
          </button>
        </div>
        <p className="muted">{status}</p>
        {mode === 'host' && (
          <div className="scenario-list">
            {devices.map((device) => (
              <button key={device.id} type="button" className="option-card" onClick={() => connect(device.id)}>
                <strong>{device.name}</strong>
                <span>{device.id}</span>
              </button>
            ))}
          </div>
        )}
        {mode === 'guest' && (
          <div className="stat-card">
            <span>房间号</span>
            <strong>{roomCode}</strong>
          </div>
        )}
        {status.includes('回退') && (
          <button type="button" className="ghost" onClick={onFallback}>
            回退到本地双人对战
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="bluetooth-lobby">
      <div className="stats-row">
        <div className="stat-card">
          <span>连接状态</span>
          <strong>{status}</strong>
        </div>
        <div className="stat-card">
          <span>你执</span>
          <strong>{playerColor === 'white' ? '白方' : '黑方'}</strong>
        </div>
      </div>
      <div className="board-wrap">
        <ChessBoard
          fen={fen}
          playerColor={playerColor}
          interactive={localTurn && !chess.isGameOver()}
          onMove={handleMove}
          lastMove={lastMove}
          boardWidth={400}
        />
      </div>
      <div className="inline-actions">
        <button type="button" className="ghost" onClick={() => bt.send({ type: 'ping', ts: Date.now() })}>
          Ping
        </button>
        <button type="button" className="primary" onClick={saveBluetoothGame}>
          保存联机复盘
        </button>
      </div>
    </div>
  )
}
