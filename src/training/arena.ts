import { type World, type Design, neighbor, route, keys, x, z } from '../platform/delivery.ts'
import { type Machine } from '../builder/frame.ts'
import { start, advance, center, scan, compass, type Sample } from '../program/motion.ts'

export type Robot = Design & Machine
export type Setup = { world: World; robot: Robot }
export type Node = { cell: number; dir: number; cargo: boolean }
export type Observation = Node & {
  ranges?: number[]
  left: number
  front: number
  right: number
  dx: number
  dz: number
}
export type Event = {
  progress: number
  collision: boolean
  pickup: boolean
  success: boolean
  seconds: number
  action: number
  state: Observation
  next: Observation
}
export type Trial = {
  moves: number[]
  cells: number[]
  success: boolean
  collision: boolean
  seconds: number
  pickup: boolean
}
export const maxMoves = 96
export const labels = ['북', '동', '남', '서']
export function sameWorld(a: World, b: World) {
  return (
    a.start === b.start &&
    a.parcel === b.parcel &&
    a.dock === b.dock &&
    a.blocks.length === b.blocks.length &&
    a.blocks.every((v) => b.blocks.includes(v))
  )
}
export function teacher(w: World) {
  const walls = new Set(w.blocks)
  return [...(route(w.start, w.parcel, walls) + route(w.parcel, w.dock, walls))].map((a) =>
    keys.indexOf(a),
  )
}

// Each high-level action is a turn, a 3 m drive and a stop. Only the last
// few centimetres are aligned to the cell centre for repeatable decisions.
export function arena({ world: w, robot: b }: Setup) {
  const initial = start(w, b)
  const observations = new Map<number, Observation>()
  const transitions = new Map<number, Event>()
  function pose(n: Node) {
    const [x, z] = center(n.cell)
    return { ...initial, x, z, angle: n.dir * 90, cargo: n.cargo }
  }
  function observe(n: Node): Observation {
    const id = (n.cell + Number(n.cargo) * 100) * 4 + n.dir
    const cached = observations.get(id)
    if (cached) return cached
    const { front, left, right } = scan(w, b, pose(n))
    const goal = n.cargo ? w.dock : w.parcel
    const result = {
      cell: n.cell,
      dir: n.dir,
      cargo: n.cargo,
      dx: x(goal) - x(n.cell),
      dz: z(goal) - z(n.cell),
      left,
      front,
      right,
    }
    observations.set(id, result)
    return result
  }
  // Dedicated virtual 360° scanner at the cell centre. Its range comes
  // from the selected sensor. Leave V9's mounted scanner unchanged.
  const sweeps = new Map<number, number[]>()
  function survey(o: Observation) {
    let ranges = sweeps.get(o.cell)
    if (!ranges) {
      const [x, z] = center(o.cell)
      ranges = compass(w, b, { x, z })
      sweeps.set(o.cell, ranges)
    }
    return { ...o, ranges }
  }
  const first = observe({ cell: w.start, dir: 0, cargo: false })
  function execute(s: Sample, dir: number, record?: Sample[]) {
    const yaw = ((dir * 90 - s.angle + 540) % 360) - 180
    const from = s.travel
    function move(speed: number, turn: number) {
      s = advance(w, b, s, { speed, turn })
      record?.push(s)
    }
    for (let j = 0; j < Math.round(Math.abs(yaw) / 18); j++) {
      move(0, Math.sign(yaw) * 180)
      if (s.hit) return s
    }
    for (let j = 0; j < 60; j++) {
      const remaining = 3 - (s.travel - from)
      move(remaining < 0.025 ? 0 : Math.min(3, remaining * 3), 0)
      if (s.hit || s.delivered || (remaining < 0.025 && s.speed === 0)) break
    }
    return s
  }
  function step(state: Observation, dir: number): Event {
    const id = ((state.cell + Number(state.cargo) * 100) * 4 + state.dir) * 4 + dir
    const cached = transitions.get(id)
    if (cached) return cached
    const end = execute(pose(state), dir)
    const neighborId = neighbor(state.cell, dir)
    const collision = end.hit || neighborId < 0 || w.blocks.includes(neighborId)
    const cell = collision ? state.cell : neighborId
    const next = observe({ cell, dir, cargo: state.cargo || cell === w.parcel })
    const goal = state.cargo ? w.dock : w.parcel
    const progress =
      Math.abs(state.dx) +
      Math.abs(state.dz) -
      Math.abs(x(cell) - x(goal)) -
      Math.abs(z(cell) - z(goal))
    const event = {
      state,
      next,
      progress,
      collision,
      pickup: !state.cargo && next.cargo,
      success: next.cargo && cell === w.dock,
      seconds: end.tick / 10,
      action: dir,
    }
    transitions.set(id, event)
    return event
  }
  function replay(moves: number[]) {
    const frames = [initial]
    let obs = first,
      s = initial
    for (const dir of moves) {
      const event = step(obs, dir)
      if (s.tick + Math.round(event.seconds * 10) > 2400) break
      s = execute(s, dir, frames)
      if (event.collision || event.success) break
      obs = event.next
      const [x, z] = center(obs.cell)
      s = { ...s, x, z, angle: dir * 90, speed: 0 }
    }
    return frames
  }
  function rollout(choose: (o: Observation, i: number) => number, limit = maxMoves) {
    let obs = first,
      ticks = 0
    const steps: Event[] = [],
      cells = [obs.cell],
      moves: number[] = []
    for (let i = 0; i < limit; i++) {
      const event = step(obs, choose(obs, i))
      const duration = Math.round(event.seconds * 10)
      if (ticks + duration > 2400) break
      steps.push(event)
      moves.push(event.action)
      ticks += duration
      obs = event.next
      cells.push(obs.cell)
      if (event.success || event.collision || ticks >= 2400) break
    }
    const last = steps.at(-1)
    const trial: Trial = {
      moves,
      cells,
      seconds: ticks / 10,
      success: !!last?.success,
      collision: !!last?.collision,
      pickup: obs.cargo,
    }
    return { steps, trial, obs }
  }
  function follow(moves: number[]) {
    return rollout((_, i) => moves[i], moves.length)
  }
  return { first, step, rollout, follow, replay, survey }
}
export type Arena = ReturnType<typeof arena>
