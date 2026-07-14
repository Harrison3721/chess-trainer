#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { Chess } from 'chess.js'

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/validate_pgn.mjs <candidate.json>')
  process.exit(1)
}

const data = JSON.parse(fs.readFileSync(input, 'utf8'))

const stripVariations = (text) => {
  let out = ''
  let depth = 0
  for (const ch of text) {
    if (ch === '[') {
      depth += 1
      continue
    }
    if (ch === ']') {
      depth = Math.max(0, depth - 1)
      continue
    }
    if (depth === 0) out += ch
  }
  return out
}

const mainLineTokens = (solution) => {
  const cleaned = stripVariations(solution)
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\$\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const tokens = cleaned
    .split(' ')
    .map((token) => token.trim())
    .filter(Boolean)
    .filter((token) => !/^\d+\.(?:\.\.)?$/.test(token))
    .map((token) => token.replace(/^\d+\.(?:\.\.)?/, ''))
    .filter(Boolean)
    .filter((token) => !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token))
    .map((token) => token.replace(/(?:\+-|-+)$/g, ''))
    .map((token) => token.replace(/[!?]+$/g, ''))

  return tokens
}

const withValidation = data.map((puzzle) => {
  if (!puzzle.full_solution) {
    return { ...puzzle, status: 'no_main_line', validation_error: 'missing full_solution' }
  }

  const tokens = mainLineTokens(puzzle.full_solution)
  if (tokens.length === 0) {
    return { ...puzzle, status: 'no_main_line', validation_error: 'empty main line' }
  }

  try {
    const chess = new Chess(puzzle.fen)
    const played = []
    for (const san of tokens) {
      const move = chess.move(san)
      if (!move) {
        return {
          ...puzzle,
          main_line: played.join(' '),
          first_move_san: tokens[0],
          status: 'invalid_move',
          invalid_san: san,
          validation_fen: chess.fen(),
        }
      }
      played.push(san)
    }
    return {
      ...puzzle,
      main_line: played.join(' '),
      first_move_san: tokens[0],
      status: 'valid',
    }
  } catch (error) {
    return {
      ...puzzle,
      first_move_san: tokens[0],
      status: 'invalid_move',
      validation_error: error.message,
    }
  }
})

const parsed = path.parse(input)
const output = path.join(parsed.dir, `${parsed.name}-validated${parsed.ext}`)
fs.writeFileSync(output, `${JSON.stringify(withValidation, null, 2)}\n`)

const stats = withValidation.reduce((acc, puzzle) => {
  acc[puzzle.status] = (acc[puzzle.status] ?? 0) + 1
  return acc
}, {})
console.log(`Wrote ${output}`)
console.log(stats)
