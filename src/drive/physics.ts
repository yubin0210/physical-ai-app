export const wheels = [
  {
    name: '스탠다드',
    note: '평지에서 균형 잡힌 주행',
    radius: 0.45,
    mass: 0,
    grip: [0.86, 0.3, 0.16],
  },
  {
    name: '오프로드',
    note: '가파른 비탈에서 강한 접지력',
    radius: 0.54,
    mass: 2,
    grip: [0.95, 0.91, 0.24],
  },
  {
    name: '스파이크',
    note: '빙판에서 미끄러짐 감소',
    radius: 0.48,
    mass: 1,
    grip: [0.68, 0.49, 0.72],
  },
]
export const motors = [
  { name: '밸런스 모터', note: '속도와 힘의 균형', torque: 52, angularSpeed: 19, mass: 0 },
  { name: '스피드 모터', note: '평지에서 높은 최고 속도', torque: 44, angularSpeed: 32, mass: 1 },
  { name: '파워 모터', note: '비탈길에 유리한 높은 토크', torque: 120, angularSpeed: 15, mass: 3 },
]
export const sensors = [
  { name: '근접 센서', note: '6 m 안에서 정지 지점 감지', range: 6, mass: 0 },
  { name: '거리 센서', note: '12 m 앞에서 제동 준비', range: 12, mass: 1 },
  { name: '장거리 라이다', note: '24 m 앞까지 거리 측정', range: 24, mass: 2 },
]
export const tracks = [
  {
    name: '바람개비 언덕',
    surface: '잔디',
    angle: 9,
    goal: 34,
    hill: 10,
    rolling: 0.037,
    time: 13,
    margin: 1.2,
    lesson: '바퀴가 클수록 같은 회전 속도로 더 멀리 가지만, 같은 토크로 지면을 미는 힘은 약해져요.',
  },
  {
    name: '붉은 바위 협곡',
    surface: '모래',
    angle: 29,
    goal: 38,
    hill: 17,
    rolling: 0.07,
    time: 15,
    margin: 1,
    lesson:
      '모터의 힘이 충분해도 바퀴가 헛돌면 언덕을 오를 수 없어요. 토크와 접지력이 모두 필요해요.',
  },
  {
    name: '오로라 빙하',
    surface: '빙판',
    angle: 5,
    goal: 46,
    hill: 11,
    rolling: 0.012,
    time: 10,
    margin: 0.8,
    lesson: '제동 거리는 속도의 제곱에 비례해요. 빙판에서는 더 먼 곳에서 목표를 감지해야 해요.',
  },
]
export type Build = { wheel: number; motor: number; sensor: number; power: number }
export const stock: Build = { wheel: 0, motor: 0, sensor: 0, power: 85 }
export const dt = 1 / 120
const gravity = 9.81
export const mass = (b: Build) =>
  18 + wheels[b.wheel].mass + motors[b.motor].mass + sensors[b.sensor].mass
export const angle = (id: number, x: number) => {
  const t = tracks[id]
  return ((t.angle * Math.PI) / 180) * Math.max(0, Math.min(1, (x - 4) / 2, (6 + t.hill - x) / 2))
}
export function elevation(id: number, x: number) {
  const t = tracks[id]
  const k = (t.angle * Math.PI) / 180
  const rise = (d: number) => (-2 / k) * Math.log(Math.cos((d * k) / 2))
  const straight = Math.tan(k)
  if (x <= 4) return 0
  if (x <= 6) return rise(x - 4)
  if (x <= 4 + t.hill) return rise(2) + (x - 6) * straight
  return 2 * rise(2) + (t.hill - 2) * straight - rise(Math.max(0, t.hill + 6 - x))
}
export type Outcome = 'stalled' | 'late' | 'short' | 'overshot' | 'success'
export type Drive = {
  brakingDistance: number
  x: number
  v: number
  t: number
  spin: number
  peak: number
  slip: number
  brakeAt: number | null
  braking: boolean
  detected: boolean
  stall: number
  stop: number
  outcome: Outcome | null
}
export function startState(): Drive {
  return {
    brakingDistance: 0,
    x: 0,
    v: 0,
    t: 0,
    spin: 0,
    peak: 0,
    slip: 0,
    brakeAt: null,
    braking: false,
    detected: false,
    stall: 0,
    stop: 0,
    outcome: null,
  }
}
export type Input = 'auto' | 'gas' | 'brake' | 'coast'
// v is speed along the surface, x is the horizontal course position.
export function tick(s: Drive, id: number, b: Build, input: Input) {
  if (s.outcome) return
  const track = tracks[id],
    wheel = wheels[b.wheel],
    motor = motors[b.motor]
  const slope = angle(id, s.x)
  const normal = gravity * Math.cos(slope)
  const grip = wheel.grip[id] * normal
  const loss = track.rolling * normal + 0.004 * s.v * s.v
  const load = gravity * Math.sin(slope) + loss
  const remaining = track.goal - s.x
  s.detected = remaining <= sensors[b.sensor].range
  const maxBrake = Math.min(grip, 6.8)
  const brakingDistance = (s.v * s.v) / (2 * (maxBrake + loss * 0.68))
  s.brakingDistance = brakingDistance
  s.braking =
    input === 'brake' ||
    (input === 'auto' && s.detected && (s.braking || remaining <= brakingDistance + 0.08))
  if (s.braking && s.brakeAt === null) s.brakeAt = s.x
  const requested =
    (motor.torque / (wheel.radius * mass(b))) *
    Math.max(0, b.power / 100 - s.v / (wheel.radius * motor.angularSpeed))
  const force = s.braking ? -maxBrake : input === 'coast' ? 0 : Math.min(requested, grip)
  const prev = s.v
  s.v = Math.max(0, s.v + (force - load) * dt)
  s.peak = Math.max(s.peak, s.v)
  const distance = (prev + s.v) * 0.5 * dt
  s.x += distance * Math.cos(slope)
  const slipping = force > 0 && requested > grip + 0.01
  if (slipping) s.slip += dt
  s.spin += distance / wheel.radius + (slipping ? dt * (requested - grip) : 0)
  s.t += dt
  s.stall = !s.braking && s.v < 0.04 && force > 0 ? s.stall + dt : 0
  s.stop = s.braking && s.v < 0.01 ? s.stop + dt : 0
  if (s.x > track.goal + track.margin) s.outcome = 'overshot'
  else if (s.stop > 0.22) s.outcome = s.x >= track.goal - track.margin ? 'success' : 'short'
  else if (s.stall > 0.55) s.outcome = 'stalled'
  else if (s.t >= track.time) s.outcome = 'late'
}
export function simulate(id: number, b: Build) {
  const state = startState()
  while (!state.outcome) tick(state, id, b, 'auto')
  return state
}
export function optimize(id: number) {
  let best: Build | null = null,
    time = Infinity
  for (let wheel = 0; wheel < wheels.length; wheel++)
    for (let motor = 0; motor < motors.length; motor++)
      for (let sensor = 0; sensor < sensors.length; sensor++)
        for (let power = 60; power <= 100; power += 5) {
          const build = { wheel, motor, sensor, power }
          const state = simulate(id, build)
          if (state.outcome === 'success' && state.t < time) {
            time = state.t
            best = build
          }
        }
  return { best, time }
}
export const reason: Record<Outcome, string> = {
  success: '목표 지점에 정지했어요',
  stalled: '언덕에서 멈췄어요',
  late: '제한 시간이 끝났어요',
  short: '목표보다 일찍 멈췄어요',
  overshot: '목표 지점을 지나쳤어요',
}
