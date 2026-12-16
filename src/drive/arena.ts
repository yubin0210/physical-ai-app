import * as T from 'three'
import { group, Parts, black, snow, cyan, rover } from './models'
import { angle, elevation, tracks, type Build, type Drive } from './physics'
import { fleetSize, type Candidate } from './autonomy'

export type Arena = { rival?: Drive; agents?: Candidate[] }
export function decorate(a: Parts, pad: T.Group, plants: T.Group) {
  // A new starting grid on the studio's turntable.
  for (const [r, y, color] of [
    [2.72, 0.018, 0x183355],
    [2.61, 0.021, 0x00b6aa],
    [2.53, 0.024, 0x304b66],
    [2.34, 0.027, 0x45607b],
  ]) {
    a.cyl(pad, color, 0, y, 0, r, 0.005, 80)
  }
  for (let i = 0; i < 64; i++) {
    const piece = group(pad)
    piece.rotation.y = (i * Math.PI) / 32
    for (let j = 0; j < 2; j++)
      a.box(piece, (i + j) % 2 ? black : snow, 0, 0.027, 2.38 + j * 0.133, 0.245, 0.008, 0.134)
    if (i % 8 < 5) a.box(piece, cyan, 0, 0.035, 2.65, 0.251, 0.007, 0.045, 0, false)
  }
  for (const [x, y, z, k, color] of [
    [1.55, 3.86, -11, 0.81, 0xff6445],
    [4.3, 3.05, -17, 0.61, 0xffb020],
  ]) {
    const balloon = group(plants, x, y, z)
    balloon.scale.setScalar(k)
    for (let i = 0; i < 12; i++) {
      const band = group(balloon)
      band.rotation.y = (i * Math.PI) / 6
      const shape = a.sphere(band, i % 2 ? 0xfff2cc : color, 0, 0, 0.435, 0.48, 10)
      shape.scale.set(0.315, 1, 0.43)
    }
    a.cyl(balloon, color, 0, -0.79, 0, 0.22, 0.5, 12, 2.4)
    a.box(balloon, 0x97531e, 0, -1.43, 0, 0.39, 0.24, 0.37)
    for (const sign of [-1, 1]) a.cyl(balloon, black, sign * 0.14, -1.18, 0, 0.017, 0.37, 5)
  }
}
export function grid(a: Parts, scene: T.Scene, id: number, build: Build, suit: number) {
  const opponent = group(scene)
  const other = rover(a, opponent, build, suit === 4 ? 3 : 4)
  opponent.scale.setScalar(0.73)
  const fleet = group(scene)
  const bots = Array.from({ length: fleetSize }, (_, i) => {
    const bot = group(fleet)
    const paint = [0x08dfc0, 0xfbb12c, 0xa594ff, 0xff7685][i % 4]
    a.box(bot, black, 0, 0.19, 0, 1.04, 0.27, 0.68)
    a.box(bot, paint, 0, 0.47, 0, 0.74, 0.37, 0.57, 0.06)
    a.box(bot, black, 0.38, 0.5, 0, 0.03, 0.2, 0.5)
    const lamp = a.box(bot, cyan, -0.53, 0.25, 0, 0.05, 0.095, 0.57, 0, false)
    for (const x of [-0.31, 0.31])
      for (const z of [-0.36, 0.36])
        a.cyl(bot, black, x, 0.165, z, 0.166, 0.13, 8).rotation.x = Math.PI / 2
    return { bot, lamp }
  })
  return (arena: Arena, t: number) => {
    const rival = arena.rival
    opponent.visible = !!rival
    if (rival) {
      opponent.position.set(rival.x, elevation(id, rival.x) + 0.05, 1.06)
      opponent.rotation.set(0, Math.PI / 2, angle(id, rival.x), 'ZYX')
      other.update(rival.spin, t, 0)
    }
    fleet.visible = !!arena.agents
    arena.agents?.forEach(({ state: s }, i) => {
      const { bot, lamp } = bots[i]
      bot.position.set(s.x, elevation(id, s.x) + 0.055, i - 7.5)
      bot.rotation.z = angle(id, s.x)
      lamp.material = a.mat(s.braking ? 0xff3931 : cyan, false)
    })
  }
}

// A virtual multi-beam scanner, using the course surface and the two rows of
// reflector posts as collision geometry. The RGB annotations use the same map.
export function sensorOverlay(
  canvas: HTMLCanvasElement,
  camera: T.PerspectiveCamera,
  id: number,
  s: Drive,
  view: number,
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  ctx.clearRect(0, 0, w, h)
  const pt = new T.Vector3()
  function screen(x: number, y: number, z: number) {
    pt.set(x, y, z).project(camera)
    return [((1 + pt.x) * w) / 2, ((1 - pt.y) * h) / 2]
  }
  const goal = tracks[id].goal
  const z0 = camera.position.z
  const visible = (x: number, y: number) => {
    const d = x - s.x
    for (let j = 0.25; j < d; j += 0.25)
      if (elevation(id, s.x + j) > camera.position.y + ((y - camera.position.y) * j) / d)
        return false
    return d > 0.4
  }
  const labels: { x: number; y: number; width: number }[] = []
  function box(x: number, z: number, r: number, height: number, label: string) {
    const y = elevation(id, x)
    if (!visible(x, y + height)) return
    const [l, b] = screen(x, y, z - r),
      [right, top] = screen(x, y + height, z + r)
    if (l < 0 || right > w || top < 20 || b > h) return
    ctx.strokeStyle = '#39ffdc'
    ctx.lineWidth = 2
    ctx.strokeRect(l, top, right - l, b - top)
    const text = label + ' ' + (x - s.x).toFixed(1) + ' m'
    ctx.font = 'bold 12px sans-serif'
    const width = ctx.measureText(text).width + 12
    const left = Math.max(0, Math.min(w - width, (l + right - width) / 2))
    if (
      labels.some(
        (label) =>
          Math.abs(label.y - top) < 22 &&
          left < label.x + label.width + 3 &&
          label.x < left + width + 3,
      )
    )
      return
    labels.push({ x: left, y: top, width })
    ctx.fillStyle = '#062740dd'
    ctx.fillRect(left, top - 20, width, 20)
    ctx.fillStyle = '#74ffe0'
    ctx.fillText(text, left + 6, top - 6)
  }
  if (view === 4) {
    // March in horizontal distance with fixed azimuth and vertical angles.
    for (let row = -12; row <= 5; row++)
      for (let col = -45; col <= 45; col++) {
        const az = col * 0.017
        const dy = Math.tan(angle(id, s.x) + row * 0.037)
        const dx = Math.cos(az),
          dz = Math.sin(az)
        for (let d = 0.4; d <= 24; d += 0.16) {
          const x = s.x + dx * d,
            z = z0 + dz * d,
            y = camera.position.y + dy * d
          if (Math.abs(z) > 3) break
          const above = y - elevation(id, x)
          const gate =
            Math.abs(x - goal) < 0.145 &&
            (Math.abs(Math.abs(z) - 2.18) < 0.14 || (above > 3.83 && Math.abs(z) < 2.31)) &&
            above < 4.5
          const post =
            Math.abs(Math.abs(z) - 2.64) < 0.09 &&
            Math.abs(x - 0.5 - 4 * Math.round((x - 0.5) / 4)) < 0.09 &&
            above < 0.91
          if (above > 0 && !gate && !post) continue
          const [u, v] = screen(x, y, z)
          ctx.fillStyle = gate || post ? '#ffc135' : d < 7 ? '#59ffcc' : '#57c9ff'
          ctx.fillRect(u - 2, v - 2, 4, 4)
          break
        }
      }
  }
  if (view === 2 || view === 4) {
    box(goal, 0, 2.31, 4.5, '결승선')
    for (let x = 0.5; x < goal; x += 4)
      if (x - s.x < 18 && x - s.x > 2)
        for (const sign of [-1, 1]) box(x, 2.64 * sign, 0.12, 0.92, '표지')
  }
  if (view !== 3) {
    for (let d = s.brakingDistance; d > 0.45; d -= 0.35) {
      const x = s.x + d
      const [u, v] = screen(x, elevation(id, x) + 0.06, z0)
      ctx.fillStyle = d + 0.35 > s.brakingDistance ? '#ff9d2d' : '#fff'
      ctx.fillRect(u - 6, v - 2, 12, 4)
    }
  }
}
