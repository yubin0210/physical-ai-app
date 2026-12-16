import type { World } from '../platform/delivery.ts'
import { navigator } from './navigation.ts'
import { type Arena, type Event, type Observation, type Trial, maxMoves } from './arena.ts'

export type Config = {
  navigation?: {
    maps: World[]
    memory: boolean
    online?: {
      rounds: number
      count: number
      seed: number
      lr: number
      rehearsal: boolean
      updates: number
    }
  }
  method: 'q' | 'clone'
  inputs: { position: boolean; goal: boolean; lidar: boolean; heading: boolean }
  relative: boolean
  alpha: number
  gamma: number
  epochs: number
  seed: number
  hidden: number
  workers: number
  reward: string
  custom: boolean
}
export const rewardCode = `def reward(robot):
    score = robot.progress() * 2
    if robot.collided():
        score -= 24
    if robot.picked_up():
        score += 25
    if robot.reached_goal():
        score += 80
    return score - robot.duration() * 0.4
`
export const defaults: Config = {
  method: 'q',
  inputs: { position: true, goal: true, lidar: false, heading: false },
  relative: false,
  alpha: 0.45,
  gamma: 0.96,
  epochs: 512,
  seed: 42,
  hidden: 24,
  workers: 4,
  custom: false,
  reward: rewardCode,
}
export function reward(e: Event) {
  return (
    e.progress * 2 -
    Number(e.collision) * 24 +
    Number(e.pickup) * 25 +
    Number(e.success) * 80 -
    e.seconds * 0.4
  )
}
export type Network = { weights: number[][]; output: number[][] }
export type Policy = { q: Record<string, number[]>; net?: Network }
export type Point = { n: number; rate: number; reward: number; hits: number; accuracy?: number }
export function random(seed: number) {
  let value = seed >>> 0
  return () => ((value = (Math.imul(1664525, value) + 1013904223) >>> 0) + 0.5) / 4294967296
}
export function features(c: Config, o: Observation) {
  if (c.navigation) {
    // Cardinal goal components, sign and local clearance. No map ID or absolute position.
    const input = [1, Number(o.cargo)]
    for (const [d, v] of [-o.dz, o.dx, o.dz, -o.dx].entries()) {
      const distance = o.ranges![d]
      input.push(v / 10, Number(v > 0), Number(distance < 2), Math.min(distance, 9) / 9)
    }
    return input
  }
  const input = [1, Number(o.cargo)]
  if (c.inputs.position) input.push(...Array.from({ length: 99 }, (_, i) => Number(i === o.cell)))
  if (c.inputs.goal) input.push(o.dx / 10, o.dz / 8)
  if (c.inputs.heading || c.relative) input.push(...[0, 1, 2, 3].map((i) => Number(i === o.dir)))
  if (c.inputs.lidar) input.push(...[o.left, o.front, o.right].map((v) => Math.min(1, v / 9)))
  return input
}
function key(c: Config, o: Observation) {
  const k = [Number(o.cargo)]
  if (c.inputs.position) k.push(o.cell)
  if (c.inputs.goal) k.push(o.dx, o.dz)
  if (c.inputs.heading || c.relative) k.push(o.dir)
  if (c.inputs.lidar) k.push(...[o.left, o.front, o.right].map((n) => Math.floor(n * 2)))
  return k.join(',')
}
function index(c: Config, o: Observation, d: number) {
  return c.relative ? (d - o.dir + 4) % 4 : d
}
function worldDir(c: Config, o: Observation, i: number) {
  return c.relative ? (o.dir + i) % 4 : i
}
function layer(input: number[], weights: number[][]) {
  return weights.map((row) => row.reduce((s, w, i) => s + w * input[i], 0))
}
function forward(net: Network, input: number[]) {
  const hidden = [1, ...layer(input, net.weights).map(Math.tanh)]
  const scores = layer(hidden, net.output)
  return { hidden, scores }
}
const zero = [0, 0, 0, 0]
export function choose(p: Policy, c: Config, o: Observation) {
  const scores = p.net ? forward(p.net, features(c, o)).scores : (p.q[key(c, o)] ?? zero)
  return worldDir(c, o, scores.indexOf(Math.max(...scores)))
}
export function evaluate(a: Arena, p: Policy, c: Config) {
  if (c.navigation) {
    const plan = navigator()
    return a.rollout((state) => {
      const o = a.survey(state)
      const { scores } = forward(p.net!, features(c, o))
      return c.navigation!.memory ? plan(o, scores) : scores.indexOf(Math.max(...scores))
    }).trial
  }
  return a.rollout((o) => choose(p, c, o)).trial
}
export function episode(a: Arena, p: Policy, c: Config, n: number) {
  const rand = random(c.seed + Math.imul(n + 1, 2654435761))
  const epsilon = 0.02 + 0.65 * (1 - n / c.epochs) ** 3
  return a.rollout((o) => {
    if (rand() < epsilon) return Math.floor(rand() * 4)
    const scores = p.q[key(c, o)] ?? zero
    const best = Math.max(...scores)
    const ties = [0, 1, 2, 3].filter((i) => scores[i] === best)
    return worldDir(c, o, ties[Math.floor(rand() * ties.length)])
  }).trial
}
// A backwards Q-learning sweep propagates delayed rewards through the episode.
export function updateQ(p: Policy, c: Config, steps: Event[], rewards: number[]) {
  for (let i = steps.length - 1; i >= 0; i--) {
    const e = steps[i],
      id = key(c, e.state)
    const values = (p.q[id] ??= zero.slice())
    const action = index(c, e.state, e.action)
    const future = i === steps.length - 1 ? 0 : Math.max(...(p.q[key(c, e.next)] ?? zero))
    values[action] += c.alpha * (rewards[i] + c.gamma * future - values[action])
  }
}
export function makeNet(c: Config, first: Observation) {
  const rand = random(c.seed),
    size = features(c, first).length
  const matrix = (r: number, n: number) =>
    Array.from({ length: r }, () =>
      Array.from({ length: n }, () => (rand() - 0.5) * Math.sqrt(6 / n)),
    )
  return { weights: matrix(c.hidden, size), output: matrix(4, c.hidden + 1) }
}
export function probabilities(net: Network, c: Config, o: Observation) {
  return softmax(forward(net, features(c, o)).scores)
}
function softmax(scores: number[]) {
  const exp = scores.map((v) => Math.exp(v - Math.max(...scores)))
  const sum = exp.reduce((a, b) => a + b, 0)
  return exp.map((v) => v / sum)
}
// Supervised behaviour cloning, tanh hidden layer and softmax cross entropy.
export function imitate(net: Network, c: Config, steps: Event[], n: number) {
  const rand = random(c.seed + n * 1013)
  const shuffled = steps.slice()
  for (let k = shuffled.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1))
    ;[shuffled[k], shuffled[j]] = [shuffled[j], shuffled[k]]
  }
  const lr = 0.12 / Math.sqrt(1 + n / 80)
  for (const e of shuffled) learnStep(net, c, e, lr)
}
export function learnStep(net: Network, c: Config, e: Event, lr: number) {
  const input = features(c, e.state)
  const { scores, hidden } = forward(net, input)
  const deltas = softmax(scores).map((v, k) => Number(k === index(c, e.state, e.action)) - v)
  net.weights.forEach((row, j) => {
    const update =
      lr * (1 - hidden[j + 1] ** 2) * deltas.reduce((s, d, k) => s + d * net.output[k][j + 1], 0)
    for (let i = 0; i < row.length; i++) row[i] += update * input[i]
  })
  net.output.forEach((row, k) => {
    for (let j = 0; j < row.length; j++) row[j] += lr * deltas[k] * hidden[j]
  })
}
export function point(n: number, trials: Trial[], scores: number[]): Point {
  const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
  return {
    n,
    rate: avg(trials.map((t) => Number(t.success))) * 100,
    reward: avg(scores),
    hits: avg(trials.map((t) => Number(t.collision))) * 100,
  }
}
export function demonstration(a: Arena, seq: number[]) {
  if (
    !seq.length ||
    seq.length > maxMoves ||
    seq.some((x) => !Number.isInteger(x) || x < 0 || x > 3)
  )
    throw Error('시범 주행을 먼저 기록하세요.')
  const log = a.follow(seq)
  if (log.steps.length !== seq.length || log.trial.collision)
    throw Error('시범 경로에 장애물이 있습니다.')
  return log
}
