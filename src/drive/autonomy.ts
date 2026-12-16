import { startState, tick, tracks, sensors, type Build, type Drive, type Input } from './physics.ts'

export const fleetSize = 16
export const generations = 12
export const cars: Build[] = tracks.map((_, wheel) => ({
  wheel,
  motor: [0, 2, 1][wheel],
  sensor: 2,
  power: 100,
}))
export type Policy = { throttle: number; gap: number }
export const rookie: Policy = { throttle: 0.86, gap: 3.5 }
export type Score = { reward: number; rate: number }
export type Driver = {
  policy: Policy
  before: Policy
  source: '첫 모델' | '내 시범' | '예시 시범' | '강화학습'
  course: number
  history: Score[]
}
export const first: Driver = {
  policy: rookie,
  before: rookie,
  source: '첫 모델',
  course: 0,
  history: [],
}
export const initialAI = { id: 0, driver: first, archive: [] as Driver[], wins: [] as number[] }

export const remaining = (s: Drive, id: number) => tracks[id].goal - s.x
export function observe(s: Drive, id: number) {
  const distance = remaining(s, id)
  return distance <= sensors[cars[id].sensor].range ? distance - s.brakingDistance : null
}
// Sufficient statistics for a constant throttle followed by a latched brake.
export const record = () => ({ samples: 0, gas: 0, gap: null as null | number })
export function capture(log: ReturnType<typeof record>, s: Drive, id: number, input: Input) {
  if (s.brakeAt !== null) return
  if (input === 'brake') log.gap = observe(s, id)
  else {
    log.samples++
    if (input === 'gas') log.gas++
  }
}
export function imitate(log: ReturnType<typeof record>): Policy | null {
  if (log.gap === null || !log.gas) return null
  return { throttle: log.gas / log.samples, gap: log.gap }
}
export function example(id: number) {
  const log = record(),
    s = startState()
  while (!s.outcome) {
    const prev = { ...s }
    tick(s, id, cars[id], 'auto')
    capture(log, prev, id, s.braking ? 'brake' : 'gas')
  }
  return imitate(log)!
}
export function decide(s: Drive, id: number, p: Policy) {
  const gap = observe(s, id)
  return s.braking || (gap !== null && gap <= p.gap) ? 'brake' : 'gas'
}
export function advance(s: Drive, id: number, p: Policy) {
  tick(s, id, { ...cars[id], power: p.throttle * 100 }, decide(s, id, p))
}
export function runPolicy(id: number, p: Policy) {
  const s = startState()
  while (!s.outcome) advance(s, id, p)
  return s
}
export function reward(s: Drive, id: number) {
  const error = Math.abs(remaining(s, id))
  // Crossing the far boundary ends the trial at speed, so include residual stopping distance.
  const loss = error + (s.outcome === 'overshot' ? s.brakingDistance : 0)
  return (s.outcome === 'success' ? 100 : 30) - loss * 12 - s.t * 2
}
export function winner(a: Drive, b: Drive, id: number) {
  const rank = (s: Drive) =>
    s.outcome === 'success' ? Math.floor(Math.abs(remaining(s, id)) * 10) : Infinity
  if (rank(a) === rank(b)) return rank(a) === Infinity ? 0 : Math.sign(b.t - a.t)
  return rank(a) < rank(b) ? 1 : -1
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export type Candidate = { state: Drive; policy: Policy }
// Episodic reinforcement learning via cross-entropy policy search. The incumbent
// is re-evaluated alongside each new population, including after changing tracks.
export function training(id: number, start: Policy, seed = 827) {
  let center = { throttle: clamp(start.throttle, 0.78, 1), gap: clamp(start.gap, -5, 7) },
    spread = { throttle: 0.26, gap: 4 },
    best = start
  const history: Score[] = []
  function uniform() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed + 0.5) / 4294967296
  }
  const noise = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
  const population = () =>
    Array.from({ length: fleetSize }, (_, i): Candidate => ({
      state: startState(),
      policy:
        i === 0
          ? best
          : i <= 3 && history.length < 3
            ? { throttle: 0.9 + 0.1 * uniform(), gap: -4.5 + 3 * (i - 1 + uniform()) }
            : {
                throttle: clamp(center.throttle + noise() * spread.throttle, 0.78, 1),
                gap: clamp(center.gap + noise() * spread.gap, -5, 7),
              },
    }))
  let agents = population()
  function step() {
    if (history.length >= generations) return true
    for (const a of agents) if (!a.state.outcome) advance(a.state, id, a.policy)
    if (agents.some((a) => !a.state.outcome)) return false
    const ranked = agents.map((a) => ({ ...a, r: reward(a.state, id) })).sort((a, b) => b.r - a.r)
    best = ranked[0].policy
    history.push({
      reward: ranked.reduce((sum, a) => sum + a.r, 0) / fleetSize,
      rate: ranked.filter((a) => a.state.outcome === 'success').length / fleetSize,
    })
    const elite = ranked.slice(0, 4)
    const mean = (f: (p: Policy) => number) =>
      elite.reduce((sum, a) => sum + f(a.policy), 0) / elite.length
    center = { throttle: mean((p) => p.throttle), gap: mean((p) => p.gap) }
    for (const key of ['throttle', 'gap'] as const) {
      const sigma = Math.sqrt(mean((p) => (p[key] - center[key]) ** 2))
      spread[key] = Math.max(key === 'gap' ? 0.035 : 0.008, spread[key] * 0.32 + sigma * 0.83)
    }
    if (history.length === generations) return true
    agents = population()
    return false
  }
  return {
    step,
    history,
    get agents() {
      return agents
    },
    get best() {
      return best
    },
  }
}
