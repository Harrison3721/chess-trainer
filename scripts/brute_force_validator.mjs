// 把候选 FEN 列表（vision 输出）通过 chess.js brute force 跑验证
// 输入: extracted/extracted_puzzles.json 或类似，包含 {id, page, fen, chapter, ...}
// 输出: 同一结构加 validation 字段 + status

import { Chess, validateFen } from 'chess.js'
import fs from 'fs'

function safeMove(chess, mv) {
  try { return !!chess.move(mv) } catch { return false }
}

// 找任意一个强制 mate-in-N 解（ply <= maxPly）。返回 {found, sequence, mateIn}
function findMate(fen, maxPly) {
  const chess = new Chess(fen)
  for (let ply = 1; ply <= maxPly; ply += 2) {
    const r = search(chess, ply, new Map())
    if (r) return { found: true, sequence: r, mateIn: (ply + 1) / 2 }
  }
  return { found: false }
}

function orderedMoves(chess) {
  const moves = chess.moves()
  const forcing = moves.filter(m => m.includes('+') || m.includes('#') || m.includes('x'))
  return forcing.length > 0 ? forcing.concat(moves.filter(m => !forcing.includes(m))) : moves
}

function cacheKey(chess, plyLeft) {
  const [board, turn, castling, ep] = chess.fen().split(' ')
  return `${board} ${turn} ${castling} ${ep}|${plyLeft}`
}

function search(chess, plyLeft, memo) {
  if (chess.isDraw() || chess.isGameOver()) return null
  const key = cacheKey(chess, plyLeft)
  if (memo.has(key)) return memo.get(key)
  for (const m of orderedMoves(chess)) {
    if (!safeMove(chess, m)) continue
    if (chess.isCheckmate()) {
      chess.undo()
      memo.set(key, [m])
      return [m]
    }
    if (plyLeft <= 1) {
      chess.undo()
      continue
    }

    const ops = chess.moves()
    if (ops.length === 0) {
      chess.undo()
      continue
    }

    let sampleReplyLine = null
    let forcedAfterEveryReply = true
    for (const o of ops) {
      if (!safeMove(chess, o)) continue
      const r = search(chess, plyLeft - 2, memo)
      chess.undo()
      if (!r) {
        forcedAfterEveryReply = false
        break
      }
      sampleReplyLine ??= [o, ...r]
    }
    chess.undo()

    if (forcedAfterEveryReply && sampleReplyLine) {
      const line = [m, ...sampleReplyLine]
      memo.set(key, line)
      return line
    }
  }
  memo.set(key, null)
  return null
}

// 主入口
const input = process.argv[2]
const maxPly = parseInt(process.argv[3] || '5')
const text = input === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(input, 'utf8')
const arr = JSON.parse(text)
console.log(`Running ${arr.length} fens (maxPly=${maxPly})...`)
const t0 = Date.now()
const out = []
let stats = { invalid_fen: 0, no_solution: 0, solved: 0, error: 0 }
for (const item of arr) {
  const fen = item.fen
  const vr = validateFen(fen)
  if (!vr.ok) {
    stats.invalid_fen++
    out.push({ ...item, status: 'invalid_fen', error: vr.error })
    continue
  }
  let r
  try {
    r = findMate(fen, maxPly)
  } catch (e) {
    stats.error++
    out.push({ ...item, status: 'engine_error', error: String(e) })
    continue
  }
  if (r.found) {
    stats.solved++
    out.push({
      ...item,
      status: 'solved',
      solution: r.sequence.join(' '),
      mateIn: r.mateIn,
      validation: 'brute_force_passed'
    })
  } else {
    stats.no_solution++
    out.push({ ...item, status: 'no_solution_validation_failed' })
  }
}
console.log(`Done: ${arr.length} in ${Date.now() - t0}ms | invalid=${stats.invalid_fen} no_solution=${stats.no_solution} solved=${stats.solved}`)
const outPath = input.replace(/\.json$/, '-validated.json')
fs.writeFileSync(outPath, JSON.stringify(out, null, 2))
console.log(`Wrote ${outPath}`)
