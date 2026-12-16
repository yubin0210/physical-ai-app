export const courses = [
  {
    title: '깃발을 향해',
    concept: '탐색과 학습',
    task: '바위를 피해 깃발에 도착하세요.',
    help: '16대가 같은 경로를 함께 배워요. 훈련한 다음 ‘주행 시험’으로 혼자 갈 수 있는지 확인하세요.',
    lesson:
      '처음에는 다양한 길을 시도하고, 훈련이 진행되면 높은 보상을 기대할 수 있는 길을 더 자주 골라요.',
    rows: [
      '....#.......',
      '..#.#...##..',
      'S.#...#....G',
      '..###.#..#..',
      '...$..#..#..',
      '......#.....',
    ],
    need: 0,
    limit: 48,
  },
  {
    title: '보물 수집가',
    concept: '보상 설계',
    task: '코인 2개를 모두 모은 뒤 깃발에 도착하세요.',
    help: '깃발만 보고 가면 코인을 놓쳐요. 코인 보상을 50점 이상으로 올리고 새로 훈련해 보세요.',
    lesson:
      '보상을 어디에 얼마나 주는지에 따라 같은 지형에서도 경로가 달라져요. 코인을 이미 얻었는지도 상태에 포함해야 해요.',
    rows: [
      '..$.........',
      '..#....#....',
      'S..........G',
      '....##...#..',
      '........$...',
      '............',
    ],
    need: 2,
    limit: 48,
  },
  {
    title: '최단 경로 챌린지',
    concept: '보상과 목표',
    task: '코인의 유혹을 이겨 내고 13번 이내에 도착하세요.',
    help: '코인을 좇느라 길이 길어지나요? 코인 보상을 0점으로 낮추고 이동 비용을 높여 보세요.',
    lesson:
      '높은 보상이 실제 목표와 늘 일치하지는 않아요. 이동 시간처럼 중요한 조건을 보상에 반영하고 시험으로 검증해요.',
    rows: [
      '.$..........',
      '....#...#...',
      'S...#...#..G',
      '............',
      '..#..###....',
      '..........$.',
    ],
    need: 0,
    limit: 13,
  },
]
export const COLS = 12,
  ROWS = 6,
  BOTS = 16,
  MAX_STEPS = 48,
  BATCHES = 64
export const baseRewards = { goal: 100, coin: 10, wall: -30, move: -1 }
export type Rewards = typeof baseRewards
export type Course = (typeof courses)[number]
export type Table = Record<number, number[]>
export type State = { pos: number; mask: number }
export type Move = State & { wall: boolean; score: number; finish: boolean }
export function board(course: Course) {
  const tiles = course.rows.join('')
  const bits: number[] = []
  let count = 0
  for (let i = 0; i < tiles.length; i++) bits[i] = tiles[i] === '$' ? 1 << count++ : 0
  return { course, tiles, bits, origin: tiles.indexOf('S'), goal: tiles.indexOf('G') }
}
export type Board = ReturnType<typeof board>
export const boards = courses.map(board)
const offsets = [-COLS, 1, COLS, -1]
export function destination(b: Board, pos: number, dir: number) {
  const n = pos + offsets[dir]
  if (
    !b.tiles[n] ||
    b.tiles[n] === '#' ||
    (dir === 1 && pos % COLS === COLS - 1) ||
    (dir === 3 && pos % COLS === 0)
  )
    return pos
  return n
}
export function move(b: Board, s: State, dir: number, r: Rewards): Move {
  const pos = destination(b, s.pos, dir)
  const mask = s.mask | b.bits[pos]
  const finish = pos === b.goal
  const wall = s.pos === pos
  const score =
    r.move + (finish ? r.goal : 0) + (wall ? r.wall : 0) + (mask !== s.mask ? r.coin : 0)
  return { pos, mask, finish, wall, score }
}
export const key = (s: State) => s.pos + s.mask * COLS * ROWS
export function passed(b: Board, s: State, steps: number) {
  return s.pos === b.goal && steps <= b.course.limit && countCoins(s.mask) >= b.course.need
}
export const countCoins = (mask: number) => mask.toString(2).split('1').length - 1
const actions = [0, 1, 2, 3]
function allowed(b: Board, s: State, sensor: boolean) {
  return sensor ? actions.filter((d) => destination(b, s.pos, d) !== s.pos) : actions
}
export function best(b: Board, s: State, q: Table, sensor: boolean) {
  const values = q[key(s)] || [0, 0, 0, 0]
  return allowed(b, s, sensor).reduce((a, d) => (values[d] > values[a] ? d : a))
}
export type Summary = {
  rewards: Rewards
  sensor: boolean
  rate: number
  steps: number
  success: boolean
  coins: number
  finished: boolean
}
export interface Experiment {
  previous?: Summary
  rewards: Rewards
  sensor: boolean
  q: Table
  batch: number
  recent: boolean[]
  curve: number[]
  seed: number
}
export function experiment(rewards: Rewards = baseRewards, sensor = false): Experiment {
  return { rewards: { ...rewards }, sensor, q: {}, batch: 0, recent: [], curve: [], seed: 42 }
}
export const rate = (e: Experiment) =>
  Math.round((100 * e.recent.filter(Boolean).length) / (e.recent.length || 1))
export const spawn = (b: Board): Move => ({
  pos: b.origin,
  mask: 0,
  wall: false,
  score: 0,
  finish: false,
})
// Each tick all agents take one action. They share estimates but explore independently.
export function trainBatch(b: Board, e: Experiment) {
  const random = () => {
    e.seed = (Math.imul(e.seed, 1664525) + 1013904223) >>> 0
    return e.seed / 4294967296
  }
  const exploration = 0.025 + 0.96 * (1 - Math.min(1, e.batch / BATCHES)) ** 2
  const paths = Array.from({ length: BOTS }, () => [spawn(b)])
  for (let t = 1; t <= MAX_STEPS; t++) {
    for (const path of paths) {
      const s = path[path.length - 1]
      if (s.finish) continue
      const options = allowed(b, s, e.sensor)
      const dir =
        random() < exploration
          ? options[Math.floor(random() * options.length)]
          : best(b, s, e.q, e.sensor)
      const next = move(b, s, dir, e.rewards)
      const values = (e.q[key(s)] ??= [0, 0, 0, 0])
      const future =
        next.finish || t === MAX_STEPS ? 0 : (e.q[key(next)]?.[best(b, next, e.q, e.sensor)] ?? 0)
      values[dir] += 0.25 * (next.score + 0.97 * future - values[dir])
      path.push(next)
      if (next.finish || t === MAX_STEPS) e.recent.push(passed(b, next, t))
    }
  }
  e.batch++
  e.recent = e.recent.slice(-50)
  e.curve.push(rate(e))
  return paths
}
export function evaluate(b: Board, e: Experiment, sensor = e.sensor) {
  const path = [spawn(b)]
  let score = 0
  const seen = new Set<number>()
  while (path.length <= MAX_STEPS) {
    const s = path[path.length - 1]
    if (s.finish || seen.has(key(s))) break
    seen.add(key(s))
    const next = move(b, s, best(b, s, e.q, sensor), e.rewards)
    path.push(next)
    score += next.score
  }
  const last = path[path.length - 1]
  return { path, score, last, steps: path.length - 1, success: passed(b, last, path.length - 1) }
}

export function summarize(b: Board, e: Experiment): Summary {
  const result = evaluate(b, e)
  return {
    rewards: { ...e.rewards },
    sensor: e.sensor,
    rate: rate(e),
    steps: result.steps,
    success: result.success,
    coins: countCoins(result.last.mask),
    finished: result.last.finish,
  }
}
