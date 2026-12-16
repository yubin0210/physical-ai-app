import { advance, start, waypoints, center, clamp, type Sample } from '../program/motion.ts'
import type { Setup } from '../training/arena.ts'
import { parseProject } from '../platform/project.ts'
import { valid } from '../builder/frame.ts'

export const horizon = 2400
export type Command = { speed: number; turn: number }
export const features = [
  'distance_3m',
  'yaw_180',
  'speed_3mps',
  'left_24m',
  'front_24m',
  'right_24m',
  'cargo',
]
export type Network = {
  format: 'robolab.control.v1'
  name: string
  features: string[]
  layers: { weight: number[][]; bias: number[] }[]
}
export function parseNetwork(raw: string): Network {
  const invalid = () => {
    throw Error('7개 입력과 2개 출력을 갖는 RoboLab 연속 제어 모델 JSON을 선택하세요.')
  }
  if (raw.length > 1000000) invalid()
  const net = JSON.parse(raw) as Network
  if (
    net?.format !== 'robolab.control.v1' ||
    typeof net.name !== 'string' ||
    !net.name.trim() ||
    net.name.length > 40 ||
    JSON.stringify(net.features) !== JSON.stringify(features) ||
    !Array.isArray(net.layers) ||
    net.layers.length < 1 ||
    net.layers.length > 4
  )
    invalid()
  const ok = (n: number) => Number.isFinite(n) && Math.abs(n) <= 10000
  let n = features.length
  for (const { weight, bias } of net.layers) {
    if (
      !Array.isArray(bias) ||
      !bias.length ||
      bias.length > 128 ||
      !bias.every(ok) ||
      !Array.isArray(weight) ||
      weight.length !== bias.length ||
      !weight.every((row) => Array.isArray(row) && row.length === n && row.every(ok))
    )
      invalid()
    n = bias.length
  }
  if (n !== 2) invalid()
  return net
}
export function predict(model: Network, features: number[]): Command {
  let input = features
  for (const [i, layer] of model.layers.entries()) {
    input = layer.weight.map((row, j) => {
      const v = row.reduce((s, w, k) => s + w * input[k], layer.bias[j])
      return i === model.layers.length - 1 ? clamp(v, 1) : Math.tanh(v)
    })
  }
  return { speed: input[0] * 3, turn: input[1] * 180 }
}
export function parseRig(text: string): Setup {
  const { format, world, robot } = JSON.parse(text)
  const { frame, ...parts } = robot
  if (format !== 'robolab.rig.v1' || (frame !== undefined && !valid(frame)))
    throw Error('로봇과 지도 파일을 확인하세요.')
  parseProject(JSON.stringify({ format: 'robolab.delivery.v1', world, robot: parts, runs: [] }))
  return { world, robot }
}

export function simulation({ world, robot }: Setup) {
  const path = waypoints(world)
  const origin = center(world.start)
  let index = 0
  let state = start(world, robot)
  function distance() {
    return Math.hypot(path[index][0] - state.x, path[index][1] - state.z)
  }
  function observe() {
    const { x, z, angle, speed, front, left, right, cargo } = state
    const [gx, gz] = path[index]
    const [px, pz] = path[index - 1] ?? origin
    const yaw = (Math.atan2(gx - x, z - gz) * 180) / Math.PI
    const error = ((yaw - angle + 540) % 360) - 180
    const d = distance()
    const cross = Math.abs((gz - pz) * (x - px) - (gx - px) * (z - pz)) / 3
    const vector = [
      Math.min(1, d / 3),
      error / 180,
      clamp(speed / 3, 1),
      left / 24,
      front / 24,
      right / 24,
      +cargo,
    ].map(Math.fround)
    return { vector, distance: d, error, cross, index, waypoints: path.length, goal: [gx, gz] }
  }
  let obs = observe()
  let total = 0
  function info() {
    const terminated = state.hit || state.delivered
    const truncated = !terminated && state.tick >= horizon
    return { state, obs, terminated, truncated, total }
  }
  function step(cmd: Command) {
    if (state.hit || state.delivered || state.tick >= horizon)
      throw Error('종료된 실험입니다. 다시 시작하세요.')
    if (!Number.isFinite(cmd.speed) || !Number.isFinite(cmd.turn))
      throw Error('속도와 회전은 유한한 숫자여야 합니다.')
    const previous = state
    state = advance(world, robot, state, { speed: clamp(cmd.speed, 3), turn: clamp(cmd.turn, 180) })
    const progress = obs.distance - distance()
    if (distance() < 0.32 && index < path.length - 1) index++
    obs = observe()
    const reward =
      progress -
      0.01 -
      0.015 * obs.cross +
      (state.cargo && !previous.cargo ? 5 : 0) +
      (state.delivered ? 20 : 0) -
      (state.hit ? 20 : 0)
    total += reward
    return { ...info(), reward }
  }
  return { info, step }
}
export type Info = ReturnType<ReturnType<typeof simulation>['info']>
export type Reading = Info['obs']
export function teacher(o: Reading): Command {
  return {
    speed: Math.min(3, 2.5 * o.distance) * Math.max(0, 1 - Math.abs(o.error) / 30),
    turn: clamp(6 * o.error, 180),
  }
}
export type Trace = {
  frames: Sample[]
  sensors: Reading[]
  commands: Command[]
  rewards: number[]
  total: number
  rmse: number
}
export function track(setup: Setup) {
  const sim = simulation(setup)
  let v = sim.info()
  const frames = [v.state],
    sensors = [v.obs],
    commands: Command[] = [],
    rewards: number[] = []
  function step(action: Command) {
    const next = sim.step(action)
    commands.push({ speed: clamp(action.speed, 3), turn: clamp(action.turn, 180) })
    rewards.push(next.reward)
    frames.push(next.state)
    sensors.push(next.obs)
    v = next
  }
  return {
    step,
    info: () => v,
    done: () => v.terminated || v.truncated,
    trace(): Trace {
      return {
        frames,
        sensors,
        commands,
        rewards,
        total: v.total,
        rmse: Math.sqrt(
          sensors.slice(1).reduce((s, o) => s + o.cross ** 2, 0) / Math.max(1, commands.length),
        ),
      }
    },
  }
}
export function rollout(setup: Setup, net?: Network) {
  const r = track(setup)
  while (!r.done()) {
    const { obs } = r.info()
    r.step(net ? predict(net, obs.vector) : teacher(obs))
  }
  return r.trace()
}
export function traceCsv(run: Trace) {
  return [
    'time_s,x_m,z_m,heading_deg,speed_mps,command_mps,command_deg_s,applied_deg_s,left_m,front_m,right_m,distance_m,error_deg,cross_m,waypoint,cargo,reward,hit,delivered,next_x_m,next_z_m,next_heading_deg,next_speed_mps,next_cargo',
    ...run.commands.map((c, i) => {
      const s = run.frames[i],
        o = run.sensors[i],
        next = run.frames[i + 1]
      return [
        i / 10,
        s.x,
        s.z,
        s.angle,
        s.speed,
        c.speed,
        c.turn,
        next.rate,
        s.left,
        s.front,
        s.right,
        o.distance,
        o.error,
        o.cross,
        o.index,
        +s.cargo,
        run.rewards[i],
        +next.hit,
        +next.delivered,
        next.x,
        next.z,
        next.angle,
        next.speed,
        +next.cargo,
      ].join(',')
    }),
  ].join('\r\n')
}
