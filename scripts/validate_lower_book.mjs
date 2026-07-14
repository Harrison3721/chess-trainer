// Validate lower book (Ch.8+) puzzles — PGN walk + terminal-symbol heuristics
// Usage: node scripts/validate_lower_book.mjs <input.json>
import { Chess, validateFen } from 'chess.js'
import fs from 'node:fs'

const inputFile = process.argv[2] || 'extracted/candidate_fens_lower_pass1.json'
const puzzles = JSON.parse(fs.readFileSync(inputFile, 'utf-8'))

function stripBraces(line) {
  // remove [...] variations and {comments}
  return line
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractResult(pgn) {
  const m = pgn.match(/(1-0|0-1|1\/2-1\/2|½-½|\*)\s*$/)
  return m ? (m[1] === '½-½' ? '1/2-1/2' : m[1]) : null
}

function evaluateMaterial(chess) {
  // simple: count total material points white - black
  const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
  let w = 0, b = 0
  const board = chess.board()
  for (const row of board) {
    for (const sq of row) {
      if (!sq) continue
      const v = values[sq.type] || 0
      if (sq.color === 'w') w += v
      else b += v
    }
  }
  return w - b
}

function validatePuzzle(puzzle) {
  const { fen, full_solution: fullSol, goal, side_to_move: stm } = puzzle
  // FEN OK?
  const fenCheck = validateFen(fen)
  if (!fenCheck.ok) {
    return { ...puzzle, status: 'invalid_fen', error: fenCheck.error }
  }

  if (!fullSol) {
    return { ...puzzle, status: 'no_solution' }
  }

  const result = extractResult(fullSol)
  const cleaned = stripBraces(fullSol)
  // split into moves, drop result tokens (handles both ASCII and Unicode)
  const tokens = cleaned.split(/\s+/).filter(t => !/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(t))

  const chess = new Chess(fen)
  const moves = []
  for (const raw of tokens) {
    // Strip move number prefixes like "1.", "12..." (handles "1...", "12..." etc)
    let san = raw.replace(/^\d+\.(\.\.)?/, '').trim()
    if (!san) continue
    try {
      const move = chess.move(san)
      if (!move) {
        return { ...puzzle, status: 'invalid_move', failed_at: san, moves_so_far: moves.join(' ') }
      }
      moves.push(san)
    } catch (e) {
      return { ...puzzle, status: 'invalid_move', failed_at: san, error: String(e.message || e), moves_so_far: moves.join(' ') }
    }
  }

  // Final position check
  const finalFen = chess.fen()
  let terminalStatus = 'unknown'
  if (chess.isCheckmate()) terminalStatus = 'checkmate'
  else if (chess.isStalemate()) terminalStatus = 'stalemate'
  else if (chess.isInsufficientMaterial()) terminalStatus = 'insufficient'
  else if (chess.isThreefoldRepetition()) terminalStatus = 'threefold'
  else if (chess.isDraw()) terminalStatus = 'draw'
  else {
    const mat = evaluateMaterial(chess)
    if (stm === 'w') terminalStatus = mat > 3 ? 'white_advantage' : mat < -3 ? 'black_advantage' : 'material_balanced'
    else terminalStatus = mat < -3 ? 'black_advantage' : mat > 3 ? 'white_advantage' : 'material_balanced'
  }

  return {
    ...puzzle,
    status: 'valid',
    main_line: moves.join(' '),
    first_move_san: moves[0] || '',
    final_fen: finalFen,
    result,
    terminal_status: terminalStatus,
    terminal_matches_goal: checkGoalMatch(goal, result, terminalStatus, stm, chess),
  }
}

function checkGoalMatch(goal, result, terminalStatus, stm, chess) {
  // Map common chess symbols
  // +-: white winning (material + or checkmate)
  // -+: black winning
  // =: draw
  // #: checkmate
  if (goal === '#') return terminalStatus === 'checkmate'
  if (goal === '+-') {
    // white to win (stm=w) — checkmate or material > 3
    if (result === '1-0' || terminalStatus === 'checkmate') return true
    return terminalStatus === 'white_advantage' || terminalStatus === 'checkmate'
  }
  if (goal === '-+') {
    if (result === '0-1' || terminalStatus === 'checkmate') return true
    return terminalStatus === 'black_advantage' || terminalStatus === 'checkmate'
  }
  if (goal === '=') {
    // draw/stalemate expected
    return result === '1/2-1/2' || terminalStatus === 'stalemate' || terminalStatus === 'draw' || terminalStatus === 'insufficient'
  }
  return null  // unknown goal
}

const stats = { valid: 0, invalid_fen: 0, invalid_move: 0, no_solution: 0, goal_mismatch: 0 }
const out = puzzles.map(p => {
  const r = validatePuzzle(p)
  if (r.status === 'valid') {
    stats.valid++
    if (r.terminal_matches_goal === false) stats.goal_mismatch++
  } else if (r.status === 'invalid_fen') stats.invalid_fen++
  else if (r.status === 'invalid_move') stats.invalid_move++
  else if (r.status === 'no_solution') stats.no_solution++
  return r
})

console.log('Validation stats:', stats)
const outFile = inputFile.replace(/\.json$/, '-validated.json')
fs.writeFileSync(outFile, JSON.stringify(out, null, 2))
console.log(`Wrote ${out.length} puzzles to ${outFile}`)