import type { Build } from '../drive/physics.ts'

export const width = 11,
  height = 9,
  limit = 256
export const keys = 'URDL'
export type Design = Build & { name: string; suit: number }
export type World = { name: string; start: number; parcel: number; dock: number; blocks: number[] }
export type Mode = 'sensor' | 'map' | 'manual' | 'python'
export type Run = {
  mode: Mode
  actions: string
  cost: number
  turns: number
  collisions: number
  delivered: boolean
}
export type Project = { format: 'robolab.delivery.v1'; world: World; robot: Design; runs: Run[] }
export const worlds: World[] = [
  {
    name: '햇살 배송소',
    start: 78,
    parcel: 49,
    dock: 20,
    blocks: [
      12, 13, 16, 26, 30, 35, 36, 40, 45, 46, 51, 52, 57, 59, 60, 64, 70, 72, 73, 74, 80, 86,
    ],
  },
  {
    name: '바람길 정원',
    start: 89,
    parcel: 14,
    dock: 87,
    blocks: [
      2, 5, 7, 13, 16, 18, 24, 27, 29, 31, 34, 35, 38, 40, 42, 51, 53, 56, 57, 58, 59, 60, 62, 64,
      68, 73, 75, 79, 81, 82, 83, 84, 86, 90,
    ],
  },
  {
    name: '미로 연구동',
    start: 88,
    parcel: 10,
    dock: 4,
    blocks: [
      1, 6, 12, 14, 15, 16, 17, 19, 20, 23, 25, 30, 36, 38, 39, 41, 43, 45, 46, 47, 49, 53, 58, 60,
      61, 62, 64, 66, 67, 69, 73, 75, 80, 82, 83, 84, 86, 89, 93,
    ],
  },
]
export const x = (cell: number) => cell % width
export const z = (cell: number) => Math.floor(cell / width)
export function neighbor(cell: number, d: number) {
  const a = x(cell) + [0, 1, 0, -1][d],
    b = z(cell) + [-1, 0, 1, 0][d]
  return a < 0 || a >= width || b < 0 || b >= height ? -1 : a + b * width
}
export const range = (r: Design) => [1, 2, 4][r.sensor]
export function scan(w: World, cell: number, distance: number) {
  const cells: number[] = []
  for (let d = 0; d < 4; d++) {
    let next = cell
    for (let n = 0; n < distance; n++) {
      next = neighbor(next, d)
      if (next === -1) break
      cells.push(next)
      if (w.blocks.includes(next)) break
    }
  }
  return cells
}
export function initial(w: World) {
  return { cell: w.start, dir: 2, cargo: false, delivered: false, turns: 0, cost: 0, collisions: 0 }
}
export type State = ReturnType<typeof initial>
export function step(w: World, r: Design, s: State, d: number): State {
  if (s.delivered || !Number.isInteger(d) || d < 0 || d > 3)
    throw Error('실행할 수 없는 명령이에요.')
  const n = neighbor(s.cell, d)
  const blocked = n === -1 || w.blocks.includes(n)
  const cell = blocked ? s.cell : n
  const diff = Math.abs(d - s.dir),
    turns = Math.min(diff, 4 - diff)
  const cargo = s.cargo || cell === w.parcel
  const cost =
    turns * [3, 5, 2][r.motor] +
    (blocked ? 15 : [9, 11, 10][r.wheel] + r.sensor + Math.ceil(r.power / 20))
  return {
    cell,
    dir: d,
    cargo,
    delivered: cargo && cell === w.dock,
    cost: s.cost + cost,
    turns: s.turns + turns,
    collisions: s.collisions + Number(blocked),
  }
}
export function simulate(p: Project, actions: string, mode: Mode) {
  if (actions.length > limit || /[^URDL]/.test(actions)) throw Error('방향 명령을 확인하세요.')
  const path = [initial(p.world)]
  for (const a of actions) path.push(step(p.world, p.robot, path.at(-1)!, keys.indexOf(a)))
  const { cost, turns, collisions, delivered } = path.at(-1)!
  const run: Run = { mode, actions, cost, turns, collisions, delivered }
  return { path, run }
}
// Search on the known map. Unknown cells stay traversable until observed.
export function route(start: number, target: number, walls: Set<number>) {
  const queue = [{ cell: start, actions: '' }]
  const seen = new Set([start])
  for (const { cell, actions } of queue) {
    if (cell === target) return actions
    for (let d = 0; d < 4; d++) {
      const n = neighbor(cell, d)
      if (n < 0 || seen.has(n) || walls.has(n)) continue
      seen.add(n)
      queue.push({ cell: n, actions: actions + keys[d] })
    }
  }
  throw Error('길이 막혔어요. 로봇에서 상자와 깃발까지 길을 열어 주세요.')
}
export function plan(p: Project, mode: 'map' | 'sensor') {
  const { world: w, robot: r } = p
  const known = new Set(mode === 'map' ? w.blocks : [])
  let s = initial(w),
    actions = ''
  while (!s.delivered && actions.length < limit) {
    for (const cell of scan(w, s.cell, range(r))) if (w.blocks.includes(cell)) known.add(cell)
    const next = route(s.cell, s.cargo ? w.dock : w.parcel, known)[0]
    actions += next
    s = step(w, r, s, keys.indexOf(next))
  }
  return simulate(p, actions, mode)
}
export function createProject(world: World, robot: Design): Project {
  return { format: 'robolab.delivery.v1', world, robot, runs: [] }
}
export function append(p: Project, run: Run) {
  return {
    ...p,
    runs: [run, ...p.runs.filter((r) => r.mode !== run.mode || r.actions !== run.actions)].slice(
      0,
      12,
    ),
  }
}
