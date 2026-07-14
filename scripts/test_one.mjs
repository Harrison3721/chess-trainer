import { Chess, validateFen } from 'chess.js'

// 假设从图读出的 FEN：
const candidate = 'r1b2r1k/R6p/3qNp2/3Pn3/1p1b4/1P6/3QPPP1/4R1K1 w - - 0 1'
console.log('FEN:', candidate)
console.log('validate:', validateFen(candidate).ok, validateFen(candidate).error)
