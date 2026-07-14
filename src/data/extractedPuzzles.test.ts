import { Chess, validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import sacrificeRaw from '../../extracted/final_fens_sacrifice.json'
import { extractedTacticPuzzles } from './extractedPuzzles'

describe('extractedTacticPuzzles', () => {
  it('contains real distinct FENs from the scanned pages', () => {
    expect(extractedTacticPuzzles.length).toBeGreaterThanOrEqual(30)
    expect(new Set(extractedTacticPuzzles.map((puzzle) => puzzle.id)).size).toBe(extractedTacticPuzzles.length)
    expect(new Set(extractedTacticPuzzles.map((puzzle) => puzzle.fen)).size).toBeGreaterThanOrEqual(30)
  })

  it('has valid FENs and legal mating first moves', () => {
    const mate1 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '一步将死')
    for (const puzzle of mate1) {
      const fenResult = validateFen(puzzle.fen)
      expect(fenResult.ok, `${puzzle.id} FEN: ${fenResult.error ?? ''}`).toBe(true)

      const chess = new Chess(puzzle.fen)
      const move = chess.move(puzzle.solution)
      expect(move, `${puzzle.id} solution ${puzzle.solution}`).not.toBeNull()
      expect(chess.isCheckmate(), `${puzzle.id} should be mate in one`).toBe(true)
      expect(puzzle.sourcePuzzleNumber).toBeGreaterThan(0)
      expect(puzzle.pageInPdf).toBeGreaterThan(0)
    }
  })

  it('keeps all imported samples in the scanned source chapter', () => {
    const mate1 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '一步将死')
    expect(new Set(mate1.map((puzzle) => puzzle.chapter))).toEqual(new Set(['一步杀']))
    expect(new Set(extractedTacticPuzzles.map((puzzle) => puzzle.sourceBook))).toEqual(new Set(['上册', '下册']))
  })

  it('tracks source puzzle numbers without duplicates', () => {
    const numbers = extractedTacticPuzzles.map((puzzle) => `${puzzle.sourceBook}-${puzzle.sourcePuzzleNumber}`)
    expect(new Set(numbers).size).toBe(numbers.length)
  })

  it('documents the intentionally skipped uncertain diagram', () => {
    expect(extractedTacticPuzzles.some((puzzle) => puzzle.sourcePuzzleNumber === 17)).toBe(false)
  })

  it('uses only complete FEN strings with active color and counters', () => {
    for (const puzzle of extractedTacticPuzzles) {
      expect(puzzle.fen.split(' ')).toHaveLength(6)
      expect(puzzle.fen).toMatch(/ [wb] - - 0 1$/)
    }
  })

  it('assigns stable ids from page and source puzzle number', () => {
    const mate1 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '一步将死')
    for (const puzzle of mate1) {
      expect(puzzle.id).toBe(`ext-mate1-p${puzzle.pageInPdf}-n${puzzle.sourcePuzzleNumber}`)
    }
  })

  it('covers the validated page sample range', () => {
    const mate1 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '一步将死')
    const pages = new Set(mate1.map((puzzle) => puzzle.pageInPdf))
    expect(pages).toEqual(new Set([8, 9, 10, 11, 12, 13, 14, 15, 16]))
  })

  it('keeps the distinct FEN ratio above the acceptance threshold', () => {
    const distinctFenCount = new Set(extractedTacticPuzzles.map((puzzle) => puzzle.fen)).size
    expect(distinctFenCount / extractedTacticPuzzles.length).toBeGreaterThanOrEqual(0.78)
  })
})

describe('extractedTacticPuzzles - mate in two', () => {
  it('contains new puzzles for chapter 2 二步杀', () => {
    const mate2 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '两步将死')
    expect(mate2.length).toBeGreaterThanOrEqual(15)
  })

  it('every mate2 solution walks to checkmate', () => {
    const mate2 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '两步将死')
    for (const puzzle of mate2) {
      const chess = new Chess(puzzle.fen)
      for (const san of puzzle.solution.split(' ')) {
        const m = chess.move(san)
        expect(m, `${puzzle.id} ${san}`).not.toBeNull()
      }
      expect(chess.isCheckmate(), `${puzzle.id}`).toBe(true)
    }
  })

  it('keeps unique FENs ratio high', () => {
    const mate2 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '两步将死')
    if (mate2.length === 0) return
    const distinct = new Set(mate2.map((puzzle) => puzzle.fen)).size
    expect(distinct / mate2.length).toBeGreaterThanOrEqual(0.7)
  })
})

describe('extractedTacticPuzzles - mate in three', () => {
  it('contains new puzzles for chapter 3 三步杀', () => {
    const mate3 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '三步将死')
    expect(mate3.length).toBeGreaterThanOrEqual(20)
  })

  it('every mate3 solution walks to checkmate', () => {
    const mate3 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '三步将死')
    for (const puzzle of mate3) {
      const chess = new Chess(puzzle.fen)
      for (const san of puzzle.solution.split(' ')) {
        const m = chess.move(san)
        expect(m, `${puzzle.id} ${san}`).not.toBeNull()
      }
      expect(chess.isCheckmate(), `${puzzle.id}`).toBe(true)
    }
  })

  it('keeps unique FENs ratio high for mate3', () => {
    const mate3 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '三步将死')
    if (mate3.length === 0) return
    const distinct = new Set(mate3.map((puzzle) => puzzle.fen)).size
    expect(distinct / mate3.length).toBeGreaterThanOrEqual(0.7)
  })

  it('all mate3 source books are 上册', () => {
    const mate3 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '三步将死')
    const books = new Set(mate3.map((puzzle) => puzzle.sourceBook))
    expect(books.size).toBe(1)
    expect([...books][0]).toBe('上册')
  })
})

describe('extractedTacticPuzzles - mate in four', () => {
  it('contains new puzzles for chapter 4 四步杀', () => {
    const mate4 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '四步将死')
    expect(mate4.length).toBeGreaterThanOrEqual(20)
  })

  it('every mate4 solution walks to checkmate', () => {
    const mate4 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '四步将死')
    for (const puzzle of mate4) {
      const chess = new Chess(puzzle.fen)
      for (const san of puzzle.solution.split(' ')) {
        const m = chess.move(san)
        expect(m, `${puzzle.id} ${san}`).not.toBeNull()
      }
      expect(chess.isCheckmate(), `${puzzle.id}`).toBe(true)
    }
  })

  it('keeps unique FENs ratio high for mate4', () => {
    const mate4 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '四步将死')
    if (mate4.length === 0) return
    const distinct = new Set(mate4.map((puzzle) => puzzle.fen)).size
    expect(distinct / mate4.length).toBeGreaterThanOrEqual(0.7)
  })

  it('all mate4 source books are 上册', () => {
    const mate4 = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '四步将死')
    const books = new Set(mate4.map((puzzle) => puzzle.sourceBook))
    expect(books.size).toBe(1)
    expect([...books][0]).toBe('上册')
  })
})

describe('extractedTacticPuzzles - sacrifice tactics', () => {
  it('contains validated puzzles for chapter 5 弃子攻杀', () => {
    const sacrifice = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '弃子攻杀')
    expect(sacrifice.length).toBeGreaterThanOrEqual(10)
  })

  it('every sacrifice main line is legal from the extracted FEN', () => {
    const sacrifice = sacrificeRaw
    for (const puzzle of sacrifice) {
      const chess = new Chess(puzzle.fen)
      for (const san of puzzle.main_line.split(' ')) {
        const m = chess.move(san)
        expect(m, `${puzzle.id} ${san}`).not.toBeNull()
      }
    }
  })

  it('keeps unique FENs ratio high for sacrifice tactics', () => {
    const sacrifice = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '弃子攻杀')
    if (sacrifice.length === 0) return
    const distinct = new Set(sacrifice.map((puzzle) => puzzle.fen)).size
    expect(distinct / sacrifice.length).toBeGreaterThanOrEqual(0.95)
  })

  it('all sacrifice source books are 上册', () => {
    const sacrifice = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '弃子攻杀')
    const books = new Set(sacrifice.map((puzzle) => puzzle.sourceBook))
    expect(books.size).toBe(1)
    expect([...books][0]).toBe('上册')
  })

  it('assigns stable ids from page, cell, and source puzzle number', () => {
    const sacrifice = extractedTacticPuzzles.filter((puzzle) => puzzle.category === '弃子攻杀')
    for (const puzzle of sacrifice) {
      const match = puzzle.id.match(/^ext-sac-p(\d+)-c(\d+)-n(\d+)$/)
      expect(match, puzzle.id).not.toBeNull()
      expect(Number(match?.[1])).toBe(puzzle.pageInPdf)
      expect(Number(match?.[3])).toBe(puzzle.sourcePuzzleNumber)
    }
  })
})
