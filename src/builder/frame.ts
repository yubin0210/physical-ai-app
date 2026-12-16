import { mass, wheels, motors, type Build } from '../drive/physics.ts'

// Dimensions and offsets in centimetres, sensor yaw clockwise in degrees.
export type Frame = {
  width: number
  length: number
  count: number
  track: number
  base: number
  right: number
  forward: number
  yaw: number
}
export type Machine = Build & { frame?: Frame }
export const standard: Frame = {
  width: 70,
  length: 132,
  count: 4,
  track: 106,
  base: 84,
  right: 0,
  forward: 15,
  yaw: 0,
}
export const presets = [
  {
    name: '미니',
    frame: { ...standard, width: 56, length: 92, count: 2, track: 92, base: 0, forward: 22 },
  },
  { name: '표준', frame: standard },
  {
    name: '탐사',
    frame: { ...standard, width: 84, length: 164, count: 6, track: 124, base: 132, forward: 50 },
  },
  {
    name: '운반',
    frame: { ...standard, width: 108, length: 202, count: 8, track: 146, base: 180, forward: 76 },
  },
]
export const limit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(value)))
export const minBase = (count: number) => 58 * (count / 2 - 1)
export function normalize(f: Frame): Frame {
  const count = [2, 4, 6, 8].includes(f.count) ? f.count : 4
  const width = limit(f.width, 54, 116),
    length = limit(f.length, Math.max(88, minBase(count) + 16), 208)
  const x = Math.floor(width / 2) - 15,
    z = Math.floor(length / 2) - 16
  return {
    width,
    length,
    count,
    track: limit(f.track, width + 36, 156),
    base: count === 2 ? 0 : limit(f.base, minBase(count), length - 16),
    right: limit(f.right, -x, x),
    forward: limit(f.forward, -z, z),
    yaw: limit(f.yaw, -180, 180),
  }
}
export function valid(value: unknown): value is Frame {
  if (!value || typeof value !== 'object') return false
  const f = value as Frame
  return (
    Object.keys(f).length === 8 &&
    Object.values(f).every(Number.isInteger) &&
    Object.entries(normalize(f)).every(([k, n]) => f[k as keyof Frame] === n)
  )
}
export function axles(f: Frame) {
  const n = f.count / 2
  return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : f.base * (i / (n - 1) - 0.5)))
}
export function metrics(b: Machine) {
  const f = b.frame ?? standard,
    w = wheels[b.wheel]
  const weight =
    mass(b) + (f.count - 4) * (1.15 + w.mass / 4) + (f.width * f.length - 70 * 132) * 0.00065
  const width = f.track / 100 + (0.3 * w.radius) / 0.45
  const length = Math.max((f.length / 100) * 1.025, f.base / 100 + 2 * 0.49 * w.radius)
  const acceleration = Math.min(
    w.grip[0] * 9.81,
    (motors[b.motor].torque * b.power) / 100 / (weight * w.radius),
  )
  const maxSpeed = (w.radius * motors[b.motor].angularSpeed * b.power) / 100
  return { weight, width, length, acceleration, maxSpeed }
}
export function parseFrame(text: string) {
  const data = JSON.parse(text)
  if (data?.format !== 'robolab.frame.v1' || !valid(data.frame))
    throw Error('올바른 차체 설계 파일을 선택해 주세요.')
  return data.frame as Frame
}
export function specs(b: Machine) {
  const f = b.frame ?? standard,
    m = metrics(b)
  return {
    custom: !!b.frame,
    wheels: f.count,
    track: f.track / 100,
    wheelbase: f.base / 100,
    width: f.width / 100,
    length: f.length / 100,
    mass: m.weight,
    sensor_right: b.frame ? f.right / 100 : 0,
    sensor_forward: b.frame ? f.forward / 100 : 0,
    sensor_yaw: f.yaw,
  }
}
