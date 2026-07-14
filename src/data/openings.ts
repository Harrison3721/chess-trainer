import { Chess, type Move } from 'chess.js'
import { evaluateBoard } from '../lib/engine'

export type OpeningNode = {
  id: string
  repertoireId: string
  fen: string
  parentId: string | null
  moveSan: string
  movePurpose: string
  bestResponse: string
  commonMistakes: string[]
  typicalTactics: string[]
  finalPawnShape: string
  middlegamePlan: string
  weight: number
}

export type OpeningRepertoire = {
  id: string
  title: string
  side: 'white' | 'black'
  rootId: string
  nodeIds: string[]
}

export type OpeningMoveClassification =
  | 'badMove'
  | 'offBookPlayable'
  | 'transposesToGoodLine'
  | 'principledRecovery'

type OpeningSeed = {
  id: string
  title: string
  side: 'white' | 'black'
  sans: string[]
  finalPawnShape: string
  middlegamePlan: string
}

const purposes = [
  '争夺中心并打开子力发展路线。',
  '回应中心压力，保持结构弹性。',
  '发展轻子，同时准备王车易位。',
  '控制关键中心格，限制对手轻子。',
  '把主力放到主动格，制造长期压力。',
  '完成王安全，进入可复用的中局结构。',
]

const responses = [
  '对手常用对称发展或直接反击中心。',
  '对手通常会补发展，并准备挑战中心兵。',
  '对手可能用兵推进赶子，争取空间。',
  '对手常用易位和重子连线化解压力。',
]

const seeds: OpeningSeed[] = [
  {
    id: 'italian-white',
    title: '白方 意大利开局',
    side: 'white',
    sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'],
    finalPawnShape: '白方 e4+d3+c3 稳固中心，保留 d4 推进机会。',
    middlegamePlan: '慢意大利结构里先完成易位，再用 Re1、Nbd2-f1-g3 和 d4 争中心。',
  },
  {
    id: 'ruy-lopez-white',
    title: '白方 西班牙开局',
    side: 'white',
    sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5'],
    finalPawnShape: '白方 e4 中心稳定，黑方 a6+b5 扩张后后翼有前进弱格。',
    middlegamePlan: '保持 e4，准备 c3+d4，利用西班牙象长期压制 c6 马。',
  },
  {
    id: 'london-white',
    title: '白方 伦敦体系',
    side: 'white',
    sans: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'e6', 'Nf3', 'c5', 'c3', 'Nc6', 'Bd3', 'Bd6'],
    finalPawnShape: '白方 d4+e3+c3 三角中心，结构稳但需要主动争 e4。',
    middlegamePlan: '用 Nbd2、O-O、Ne5 或 e4 争空间，避免机械走完后无计划。',
  },
  {
    id: 'sicilian-najdorf-black',
    title: '黑方应对 1.e4：西西里纳道尔夫',
    side: 'black',
    sans: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'],
    finalPawnShape: '黑方 d6+e5 控制中心暗格，a6 限制白方轻子和 b5 格。',
    middlegamePlan: '用 Be7、O-O、Qc7 或 b5 展开后翼反击，盯住 d4 马和 c 线。',
  },
  {
    id: 'french-black',
    title: '黑方应对 1.e4：法国防御',
    side: 'black',
    sans: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'],
    finalPawnShape: '黑方 e6+d5 对抗白方 e5 空间，核心弱点是 c8 象。',
    middlegamePlan: '用 c5、Ne7、Qc7 持续攻击 d4，并寻找 f6 破坏白方中心。',
  },
  {
    id: 'caro-kann-black',
    title: '黑方应对 1.e4：卡罗康',
    side: 'black',
    sans: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6'],
    finalPawnShape: '黑方 c6+d5 坚固，白方 h4-h5 常带来王翼空间。',
    middlegamePlan: '先把 c8 象发展出兵链，再用 e6、Nd7、Ngf6 稳住中心。',
  },
  {
    id: 'qgd-black',
    title: '黑方应对 1.d4：后翼弃兵',
    side: 'black',
    sans: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6'],
    finalPawnShape: '黑方 d5+e6 形成坚固中心，白方 c4 对 d5 长期施压。',
    middlegamePlan: '完成易位后用 Nbd7、c6 或 dxc4 选择稳固或释放中心压力。',
  },
  {
    id: 'nimzo-black',
    title: '黑方应对 1.d4：尼姆佐印度',
    side: 'black',
    sans: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'],
    finalPawnShape: '黑方用 e6+d5+c5 挑战中心，可能换 c3 制造白方叠兵。',
    middlegamePlan: '根据白方结构决定 Bxc3 或保留象，重点打击 c4 和 e4 格。',
  },
]

function makeOpeningLine(seed: OpeningSeed) {
  const chess = new Chess()
  const rootId = `${seed.id}-root`
  const nodes: OpeningNode[] = [
    {
      id: rootId,
      repertoireId: seed.id,
      fen: chess.fen(),
      parentId: null,
      moveSan: '',
      movePurpose: '起始局面，准备进入个人开局库。',
      bestResponse: '按主线进入训练。',
      commonMistakes: ['只背着法，不理解每步争夺的格子。'],
      typicalTactics: ['中心突破', '轻子发展节奏'],
      finalPawnShape: seed.finalPawnShape,
      middlegamePlan: seed.middlegamePlan,
      weight: 3,
    },
  ]

  let parentId = rootId
  seed.sans.forEach((san, index) => {
    const move = chess.move(san)
    if (!move) {
      throw new Error(`Invalid opening SAN ${seed.id}: ${san}`)
    }
    const id = `${seed.id}-${index + 1}`
    nodes.push({
      id,
      repertoireId: seed.id,
      fen: chess.fen(),
      parentId,
      moveSan: move.san,
      movePurpose: purposes[index % purposes.length],
      bestResponse: responses[index % responses.length],
      commonMistakes: ['重复移动同一枚棋子而忽视发展。', '只看能不能吃子，忘记王安全和中心。'],
      typicalTactics: ['中心兵突破', '牵制与解除牵制', '开放线上的战术'],
      finalPawnShape: seed.finalPawnShape,
      middlegamePlan: seed.middlegamePlan,
      weight: index < 6 ? 5 : 4,
    })
    parentId = id
  })

  return {
    repertoire: {
      id: seed.id,
      title: seed.title,
      side: seed.side,
      rootId,
      nodeIds: nodes.map((node) => node.id),
    } satisfies OpeningRepertoire,
    nodes,
  }
}

const built = seeds.map(makeOpeningLine)

export const openingRepertoires = built.map((item) => item.repertoire)
export const openingNodes = built.flatMap((item) => item.nodes)
export const openingNodeById = new Map(openingNodes.map((node) => [node.id, node]))

export function childrenOfOpeningNode(nodeId: string) {
  return openingNodes.filter((node) => node.parentId === nodeId)
}

export function mainLineForRepertoire(repertoireId: string) {
  return openingNodes.filter((node) => node.repertoireId === repertoireId)
}

export function classifyOpeningMove(params: {
  beforeFen: string
  playedSan: string
  bookSan?: string
  bookScore?: number
  playedScore?: number
}): OpeningMoveClassification {
  const chess = new Chess(params.beforeFen)
  const legalMove = chess.moves().includes(params.playedSan)
  if (!legalMove) {
    return 'badMove'
  }

  const bookScore = params.bookScore ?? scoreAfterMove(params.beforeFen, params.bookSan)
  const playedScore = params.playedScore ?? scoreAfterMove(params.beforeFen, params.playedSan)
  const drop = bookScore - playedScore

  if (drop > 200) {
    return 'badMove'
  }
  if (params.bookSan && params.playedSan === params.bookSan) {
    return 'transposesToGoodLine'
  }
  if (playedScore >= bookScore) {
    return 'transposesToGoodLine'
  }
  if (isPrincipledMove(params.beforeFen, params.playedSan)) {
    return 'principledRecovery'
  }
  return 'offBookPlayable'
}

function scoreAfterMove(fen: string, san?: string) {
  const chess = new Chess(fen)
  const perspective = chess.turn()
  if (san) {
    const move = chess.move(san)
    if (!move) {
      return -100_000
    }
  }
  return evaluateBoard(chess, perspective)
}

function isPrincipledMove(fen: string, san: string) {
  const chess = new Chess(fen)
  const beforeMoveNumber = Number(fen.split(' ')[5] ?? '1')
  const legal = chess.moves({ verbose: true }).find((move: Move) => move.san === san)
  if (!legal) {
    return false
  }
  if (beforeMoveNumber > 10) {
    return false
  }
  return (
    ['e4', 'd4', 'e5', 'd5', 'c4', 'c5', 'Nf3', 'Nc3', 'Nf6', 'Nc6', 'Be2', 'Be7', 'Bc4', 'Bc5'].includes(san) ||
    legal.flags.includes('k') ||
    legal.flags.includes('q') ||
    (legal.piece !== 'q' && !legal.captured)
  )
}
