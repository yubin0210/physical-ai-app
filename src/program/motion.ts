import { metrics, specs, type Machine } from '../builder/frame.ts'
import { wheels, sensors } from '../drive/physics.ts'
import { height, width, keys, neighbor, route, x, z, type World } from '../platform/delivery.ts'

export const size = 3,
  W = width * size,
  H = height * size,
  radius = 0.8,
  dt = 0.1
export const center = (id: number) => [(x(id) + 0.5) * size, (z(id) + 0.5) * size]
export const radians = (degrees: number) => (degrees * Math.PI) / 180
export const clamp = (n: number, bound: number) => Math.max(-bound, Math.min(n, bound))
export function waypoints(w: World) {
  const blocks = new Set(w.blocks)
  let id = w.start
  const path = []
  for (const target of [w.parcel, w.dock]) {
    for (const action of route(id, target, blocks)) {
      id = neighbor(id, keys.indexOf(action))
      path.push(center(id))
    }
  }
  return path
}
type Pose = { x: number; z: number; angle: number }
// Oriented vehicle footprint vs the four separating axes of a map cell.
export function overlaps(w: World, p: Pose, width: number, length: number) {
  const a = radians(p.angle),
    c = Math.cos(a),
    s = Math.sin(a),
    u = width / 2,
    v = length / 2
  const hx = Math.abs(c) * u + Math.abs(s) * v,
    hz = Math.abs(s) * u + Math.abs(c) * v
  if (p.x < hx || p.x > W - hx || p.z < hz || p.z > H - hz) return true
  const projected = 1.5 * (Math.abs(c) + Math.abs(s))
  return w.blocks.some((id) => {
    const [x, z] = center(id),
      dx = x - p.x,
      dz = z - p.z
    return (
      Math.abs(dx) < hx + 1.5 &&
      Math.abs(dz) < hz + 1.5 &&
      Math.abs(dx * c + dz * s) < u + projected &&
      Math.abs(dx * s - dz * c) < v + projected
    )
  })
}
function blocked(w: World, p: Pose) {
  if (Math.min(p.x, p.z, W - p.x, H - p.z) < radius) return true
  return w.blocks.some((id) => {
    const [x, z] = center(id)
    return (
      Math.hypot(Math.max(0, Math.abs(x - p.x) - 1.5), Math.max(0, Math.abs(z - p.z) - 1.5)) <
      radius
    )
  })
}
// Ray vs axis-aligned slabs. Legacy observations start at the circular bumper.
function distance(w: World, p: Pose, offset: number, range: number, bumper: number) {
  const a = radians(p.angle + offset)
  const dx = Math.sin(a) || 1e-12,
    dz = -Math.cos(a) || 1e-12
  let hit = Math.min(range + bumper, ((dx > 0 ? W : 0) - p.x) / dx, ((dz > 0 ? H : 0) - p.z) / dz)
  for (const id of w.blocks) {
    const [x, z] = center(id)
    const tx = (x - p.x) / dx,
      tz = (z - p.z) / dz
    const sx = 1.5 / Math.abs(dx),
      sz = 1.5 / Math.abs(dz)
    const near = Math.max(tx - sx, tz - sz)
    if (near >= 0 && near <= Math.min(tx + sx, tz + sz)) hit = Math.min(hit, near)
  }
  return Math.max(0, hit - bumper)
}
export function scan(w: World, b: Machine, p: Pose) {
  const f = b.frame,
    a = radians(p.angle)
  const origin = f
    ? {
        x: p.x + (f.right * Math.cos(a) + f.forward * Math.sin(a)) / 100,
        z: p.z + (f.right * Math.sin(a) - f.forward * Math.cos(a)) / 100,
        angle: p.angle + f.yaw,
      }
    : p
  const rays = Array.from({ length: 13 }, (_, i) =>
    distance(w, origin, i * 15 - 90, sensors[b.sensor].range, f ? 0 : radius),
  )
  return { rays, left: rays[0], front: rays[6], right: rays[12] }
}
// Virtual scanner fixed to the cardinal axes at the centre of the robot.
export function compass(w: World, b: Machine, p: { x: number; z: number }) {
  return [0, 90, 180, 270].map((angle) =>
    distance(w, { x: p.x, z: p.z, angle }, 0, sensors[b.sensor].range, radius),
  )
}
export function start(w: World, b: Machine) {
  const [x, z] = center(w.start),
    pose = { x, z, angle: 0 }
  return {
    ...pose,
    ...scan(w, b, pose),
    tick: 0,
    speed: 0,
    target: 0,
    rate: 0,
    travel: 0,
    leftTravel: 0,
    rightTravel: 0,
    body: specs(b),
    cargo: false,
    delivered: false,
    hit: false,
    collisions: 0,
    max_speed: metrics(b).maxSpeed,
  }
}
export type Sample = ReturnType<typeof start>
export function advance(
  w: World,
  b: Machine,
  s: Sample,
  command: { speed: number; turn: number },
): Sample {
  const wheel = wheels[b.wheel]
  const { acceleration: accel, width, length } = metrics(b)
  const target = clamp(command.speed, s.max_speed)
  const halfTrack = s.body.track / 2
  const rate = clamp(
    command.turn,
    b.frame ? Math.min(180, (((s.max_speed - Math.abs(target)) / halfTrack) * 180) / Math.PI) : 180,
  )
  let leftTravel = s.leftTravel,
    rightTravel = s.rightTravel
  const p = { x: s.x, z: s.z, angle: s.angle }
  let speed = s.speed,
    travel = s.travel,
    hit = false
  // 100 Hz integration within each 10 Hz controller tick.
  for (let k = 0; k < 10; k++) {
    const delta = dt / 10
    const braking = (target - speed) * speed < 0
    speed += clamp(target - speed, delta * (braking ? wheel.grip[0] * 9.81 : accel))
    const a = radians(p.angle + (rate * delta) / 2)
    const angle = (p.angle + rate * delta + 360) % 360
    const next = {
      x: p.x + Math.sin(a) * speed * delta,
      z: p.z - Math.cos(a) * speed * delta,
      angle,
    }
    if (b.frame ? overlaps(w, next, width, length) : blocked(w, next)) {
      // A stopped chassis may still rotate away from contact if it fits.
      if (!b.frame || !overlaps(w, { ...p, angle }, width, length)) {
        p.angle = angle
        leftTravel += radians(rate) * delta * halfTrack
        rightTravel -= radians(rate) * delta * halfTrack
      }
      speed = 0
      hit = true
    } else {
      p.angle = angle
      leftTravel += (speed + radians(rate) * halfTrack) * delta
      rightTravel += (speed - radians(rate) * halfTrack) * delta
      p.x = next.x
      p.z = next.z
      travel += speed * delta
    }
  }
  function close(id: number) {
    const [x, z] = center(id)
    return Math.hypot(p.x - x, p.z - z) < 1
  }
  const cargo = s.cargo || close(w.parcel)
  return {
    ...s,
    ...p,
    ...scan(w, b, p),
    tick: s.tick + 1,
    speed,
    target,
    rate,
    travel,
    leftTravel,
    rightTravel,
    hit,
    collisions: s.collisions + Number(hit && !s.hit),
    cargo,
    delivered: cargo && close(w.dock),
  }
}
export function csv(history: Sample[]) {
  const cols = [
    'tick',
    'x',
    'z',
    'angle',
    'speed',
    'target',
    'rate',
    'left',
    'front',
    'right',
    'leftTravel',
    'rightTravel',
    'hit',
    'collisions',
    'cargo',
    'delivered',
  ] as const
  return [
    'time_s,tick,x_m,z_m,heading_deg,speed_mps,target_mps,turn_deg_s,left_m,front_m,right_m,left_travel_m,right_travel_m,hit,collisions,cargo,delivered,custom,wheels,track_m,wheelbase_m,width_m,length_m,mass_kg,sensor_right_m,sensor_forward_m,sensor_yaw_deg',
    ...history.map((row) =>
      [
        row.tick / 10,
        ...cols.map((k) => Number(row[k])),
        Number(row.body.custom),
        row.body.wheels,
        row.body.track,
        row.body.wheelbase,
        row.body.width,
        row.body.length,
        row.body.mass,
        row.body.sensor_right,
        row.body.sensor_forward,
        row.body.sensor_yaw,
      ].join(','),
    ),
  ].join('\r\n')
}
