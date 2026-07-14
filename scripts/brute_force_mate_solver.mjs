// 完整的 "给定 FEN 找出所有 mate-in-1..N 解" 工具
// 用 chess.js v1.4.0 (不内置搜索) + 手写递归
// 输出 JSON: { found, mateIn, sequence, candidates }
import { Chess, validateFen } from 'chess.js'
import fs from 'fs'

// 安全 move() 包装器 — chess.js v1.x 对某些分支抛错
function safeMove(chess, mv) {
  try {
    const r = chess.move(mv)
    if (!r) return false
    return true
  } catch {
    return false
  }
}

// 找最短 mate-in-N (N <= maxPly)。ply = 半回合（白+1,黑+1...）
function findShortestMate(fen, maxPly = 6) {
  // step 1: mate-in-1?
  const ch1 = new Chess(fen)
  const m1 = ch1.moves()
  if (m1.some(m => { try { const c=new Chess(fen); c.move(m); return c.isCheckmate() } catch {return false} })) {
    const c = new Chess(fen)
    for (const m of m1) {
      try {
        c.move(m)
        if (c.isCheckmate()) return { found: true, mateIn: 1, sequence: [m] }
      } catch { /* skip */ }
    }
  }

  // step 2: mate-in-N (ply 3..maxPly)
  for (let ply = 3; ply <= maxPly; ply += 2) {
    const r = findMateAtPly(fen, ply, [], 0)
    if (r) return { found: true, mateIn: (ply + 1) / 2, sequence: r }
  }
  return { found: false }
}

function findMateAtPly(fen, plyLeft, sequence, plyDone) {
  if (plyLeft === 0) return sequence.length > 0 ? sequence.slice() : null
  const chess = new Chess(fen)
  for (const san of sequence) {
    safeMove(chess, san)
    if (chess.isCheckmate()) return sequence.slice()
  }
  if (chess.isDraw() || chess.isGameOver()) return null
  const moves = chess.moves()
  // 强制手优先（将军/吃子）减少搜索
  const forcing = moves.filter(m => m.includes('+') || m.includes('x') || m.includes('#'))
  const ordered = forcing.length > 0 ? forcing.concat(moves.filter(m => !forcing.includes(m))) : moves

  for (const mv of ordered) {
    const c2 = new Chess(fen)
    let ok = true
    for (const san of sequence) ok = safeMove(c2, san) && ok
    if (!ok) continue
    if (!safeMove(c2, mv)) continue
    if (c2.isCheckmate()) return [...sequence, mv]
    if (plyLeft <= 1) continue

    // opponent: any move -> need to find mate, so opponent must allow mate
    const opMoves = c2.moves()
    for (const om of opMoves) {
      if (!safeMove(c2, om)) continue
      if (c2.isDraw() || c2.isGameOver()) continue
      const r = findMateAtPly(c2.fen(), plyLeft - 2, [...sequence, mv, om], plyDone + 2)
      if (r) return r
    }
  }
  return null
}

// 主入口
const input = process.argv[2]
if (!input) {
  console.error('用法: node brute_force_mate_solver.mjs <input.json|->')
  process.exit(1)
}
const text = input === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(input, 'utf8')
const arr = JSON.parse(text)
console.log(`开始跑 ${arr.length} 道题...`)
const results = []
let t0 = Date.now()
let found = 0
for (const item of arr) {
  const fen = item.fen
  const id = item.id || `${item.page}_${item.cell}`
  if (!validateFen(fen).ok) {
    results.push({ ...item, status: 'invalid_fen', solution: null })
    continue
  }
  const r = findShortestMate(fen, item.maxPly || (item.chapter?.includes('四') ? 9 : item.chapter?.includes('三') ? 7 : 5))
  if (r.found) {
    found++
    results.push({ ...item, status: 'solved', solution: r.sequence.join(' '), mateIn: r.mateIn })
  } else {
    results.push({ ...item, status: 'no_solution', solution: null })
  }
  if ((results.length % 50) === 0) {
    console.log(`  ${results.length}/${arr.length} done (${Date.now() - t0}ms), found ${found}`)
  }
}
console.log(`完成: ${results.length} 道, 找到 ${found}, 耗时 ${Date.now() - t0}ms`)
fs.writeFileSync(input.replace(/\.json$/, '-solved.json'), JSON.stringify(results, null, 2))
