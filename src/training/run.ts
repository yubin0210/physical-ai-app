import Agent from './agent.ts?worker&inline'
import rewardLibrary from './reward.py?raw'
import { session } from '../program/session'
import { advance, start, waypoints, type Sample } from '../program/motion'
import { type Trial, type Setup, type Event, arena } from './arena'
import {
  type Policy,
  type Point,
  type Config,
  makeNet,
  imitate,
  demonstration,
  choose,
  evaluate,
  reward,
  point,
  updateQ,
} from './learn'

export type Snapshot = {
  setup: Setup
  config: Config
  policy: Policy
  history: Point[]
  demo: number[]
}
export type Progress = { snapshot: Snapshot; trials: Trial[] }
function resources() {
  const cleanups: (() => void)[] = []
  let stopped = false,
    paused = false
  let wake: (() => void) | undefined
  async function gate(delay = 0) {
    if (delay) await new Promise((r) => setTimeout(r, delay))
    if (paused && !stopped) await new Promise<void>((resolve) => (wake = resolve))
    if (stopped) throw Error('실험이 중지되었습니다.')
  }
  function dispose() {
    stopped = true
    wake?.()
    cleanups.splice(0).forEach((clean) => clean())
  }
  return {
    cleanups,
    gate,
    dispose,
    pause(value: boolean) {
      paused = value
      if (!paused) wake?.()
    },
  }
}
type Resources = ReturnType<typeof resources>
function lane(setup: Setup, config: Config, r: Resources) {
  const worker = new Agent()
  let cancel: (() => void) | undefined
  r.cleanups.push(() => {
    cancel?.()
    worker.terminate()
  })
  worker.postMessage({ setup, config })
  return (policy: Policy, ids: number[]) =>
    new Promise<Trial[]>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('훈련 응답 시간을 초과했습니다.')), 15000)
      cancel = () => {
        clearTimeout(timer)
        reject(Error('훈련 중지'))
      }
      worker.onmessage = (e) => {
        clearTimeout(timer)
        cancel = undefined
        resolve(e.data)
      }
      worker.onerror = (e) => {
        clearTimeout(timer)
        reject(Error(e.message || '훈련 환경을 시작하지 못했습니다.'))
      }
      worker.postMessage({ ids, policy })
    })
}
export function training(
  setup: Setup,
  config: Config,
  demo: number[],
  report: (v: Progress) => void,
) {
  const r = resources()
  async function run() {
    const env = arena(setup)
    const clone = config.method === 'clone'
    const policy: Policy = { q: {} }
    const history: Point[] = []
    const steps = clone ? demonstration(env, demo).steps : []
    if (clone) policy.net = makeNet(config, env.first)
    const workers = clone
      ? []
      : Array.from({ length: config.workers }, () => lane(setup, config, r))
    const py = !clone && config.custom ? session(rewardLibrary) : null
    if (py) {
      r.cleanups.push(py.dispose)
      await py.ready
      await py.request({ source: config.reward })
    }
    async function score(events: Event[]) {
      if (!py) return events.map(reward)
      const scores: unknown = JSON.parse((await py.request({ events })).log)
      if (
        !Array.isArray(scores) ||
        scores.length !== events.length ||
        !scores.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e6)
      )
        throw Error('보상 함수 결과를 확인하세요.')
      return scores as number[]
    }
    const batch = 8
    let trials: Trial[] = [],
      scores: number[] = []
    const interval = Math.max(batch, config.epochs / 64)
    for (let n = 0; n < config.epochs; n += batch) {
      await r.gate()
      if (policy.net) {
        for (let j = 0; j < batch; j++) {
          imitate(policy.net, config, steps, n + j)
          const one = evaluate(env, policy, config)
          trials.push(one)
          scores.push(env.follow(one.moves).steps.reduce((v, e) => v + reward(e), 0))
        }
      } else {
        // Keep episode order independent of how many CPU workers are selected.
        const runs = (
          await Promise.all(
            workers.map((work, k) =>
              work(
                policy,
                Array.from(
                  { length: batch / workers.length },
                  (_, j) => n + (k * batch) / workers.length + j,
                ),
              ),
            ),
          )
        ).flat()
        const paths = runs.map((t) => env.follow(t.moves).steps)
        const values = await score(paths.flat())
        await r.gate()
        let offset = 0
        paths.forEach((path, i) => {
          const rewards = values.slice(offset, offset + path.length)
          offset += path.length
          updateQ(policy, config, path, rewards)
          trials.push(runs[i])
          scores.push(rewards.reduce((sum, v) => sum + v, 0))
        })
      }
      if ((n + batch) % interval === 0) {
        const metric = point(n + batch, trials, scores)
        if (clone)
          metric.accuracy =
            (100 * steps.filter((e) => choose(policy, config, e.state) === e.action).length) /
            steps.length
        history.push(metric)
        await r.gate()
        report({
          snapshot: {
            setup,
            config,
            policy: structuredClone(policy),
            history: history.slice(),
            demo: clone ? demo : [],
          },
          trials: trials.slice(-4),
        })
        scores = []
        trials = []
        if (n + batch < config.epochs) await r.gate(clone ? 100 : 42)
      }
    }
  }
  return { done: run().finally(r.dispose), stop: r.dispose, pause: r.pause }
}
export function pythonTrial(
  { world, robot }: Setup,
  source: string,
  progress: (n: number) => void,
) {
  const r = resources(),
    py = session()
  r.cleanups.push(py.dispose)
  async function run() {
    let state = start(world, robot)
    const frames: Sample[] = [state]
    await py.ready
    await py.request({ source, state, path: waypoints(world) })
    while (!state.delivered && !state.hit && state.tick < 2400) {
      await r.gate()
      const cmd = await py.request({ state })
      if (cmd.finish) break
      state = advance(world, robot, state, cmd)
      frames.push(state)
      if (state.tick % 40 === 0) progress(state.tick)
    }
    return frames
  }
  return { done: run().finally(r.dispose), stop: r.dispose, pause: r.pause }
}
