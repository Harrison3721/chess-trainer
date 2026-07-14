// 用 chess.js 暴力搜索验证每题的 solution 是否真为该 depth 的最短将杀
// 并尝试找出尚未入库的题的 solution
import { Chess, validateFen } from 'chess.js'
import fs from 'fs'

// 把现有题库的 mate1 / mate2 / mate3 都跑一遍
const puzzleFiles = ['src/data/extractedPuzzles.ts', 'src/data/course.ts']
// 直接 import 不方便，改用文件解析

// 简化：手动跑 30 道真题
const mate1 = [
  ['2N5/1p6/8/2k3p1/6P1/2K5/8/5Q2 w - - 0 1', 'Qc4#'],
  ['7n/8/K6k/5Q1P/8/B7/8/8 w - - 0 1', 'Bf8#'],
  ['1Qb5/4np2/5k2/6R1/5K2/8/8/8 w - - 0 1', 'Qe5#'],
  // ... 实际不在这手动列
]

// 简单做：搜索 mate-in-N
function findMate(fen, maxDepth = 4, maxPliesPerSearch = 8) {
  const chess = new Chess(fen)
  const turn = chess.turn()
  const result = { found: false, sequence: [], depth: 0 }
  // 1. try mate-in-1
  const myMoves = chess.moves({ verbose: true })
  for (const m of myMoves) {
    chess.move(m.san)
    if (chess.isCheckmate()) {
      chess.undo()
      return { found: true, sequence: [m.san], depth: 1, mateIn: 1 }
    }
    chess.undo()
  }
  // mate-in-N brute force limited
  for (let depth = 2; depth <= maxDepth; depth++) {
    try {
      const found = expandBestMove(fen, depth, [])
      if (found) return { found: true, sequence: found.seq, depth, mateIn: depth }
    } catch (e) {
      return { found: false, error: String(e) }
    }
  }
  return result
}

function trySequence(fen, sequence) {
  // try to apply a sequence of moves from FEN; return {success, mate}
  const chess = new Chess(fen)
  for (const lan of sequence) {
    try {
      const r = chess.move(lan)
      if (!r) return { success: false, mate: false }
      if (chess.isCheckmate()) return { success: true, mate: true }
    } catch {
      return { success: false, mate: false }
    }
  }
  return { success: true, mate: chess.isCheckmate() }
}

function expandBestMove(fen, depthPlies, history) {
  // plies left to apply. find a sequence leading to mate.
  const chess = new Chess(fen)
  for (const san of history) {
    try {
      chess.move(san)
      if (chess.isCheckmate()) return { seq: history.slice(), mateAt: history.length }
    } catch {
      return null
    }
  }
  const moves = chess.moves()
  if (moves.length === 0) return null
  for (const mv of moves) {
    let didMove = false
    try {
      const r = chess.move(mv)
      didMove = !!r
    } catch { didMove = false }
    if (!didMove) continue
    if (chess.isCheckmate()) return { seq: [...history, mv], mateAt: history.length + 1 }
    if (depthPlies > 1) {
      const opMoves = chess.moves()
      for (const om of opMoves) {
        let didOp = false
        try {
          chess.move(om)
          didOp = true
        } catch { didOp = false }
        if (!didOp) continue
        if (chess.isDraw() || chess.isGameOver()) {
          chess.undo()
          continue
        }
        const inner = expandBestMove(chess.fen(), depthPlies - 2, [...history, mv, om])
        chess.undo()
        if (inner) return inner
      }
    }
    chess.undo()
  }
  return null
}

// Test: 先验证一步杀，然后用一个真实二步杀
const fensToTry = [
  // mate-in-1
  ['7n/8/K6k/5Q1P/8/B7/8/8 w - - 0 1', 1],  // Bf8#
  ['1Qb5/4np2/5k2/6R1/5K2/8/8/8 w - - 0 1', 1],  // Qe5#
  // mate-in-2 验证：从 extracted_puzzles 里抽
  ['5n2/3b4/6r1/2p4k/2Pp1N1p/1P3P2/5K2/6B1 w - - 0 1', 2], // P64-018 题
  ['8/kp2q3/p2b4/PP4n1/3brn2/2PK2N1/6B1/8 w - - 0 1', 2], // P64-021
  ['4b1k1/1b2qb2/3p2b1/3P4/2P2R2/1P1Q2N1/P4K2/4r3 w - - 0 1', 2],
] // second value is expected depth

console.log('Testing chess.js brute-force mate search')
for (const [fen, expectedDepth] of fensToTry) {
  console.log('\nFEN:', fen, 'expect depth:', expectedDepth)
  const vr = validateFen(fen)
  if (!vr.ok) {
    console.log('  invalid FEN:', vr.error)
    continue
  }
  const start = Date.now()
  const r = findMate(fen, 4, 6)
  console.log(`  ${Date.now() - start}ms`)
  console.log('  result:', JSON.stringify(r))
}
