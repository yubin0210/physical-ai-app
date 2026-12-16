import * as T from 'three'
import { axles, type Frame } from '../builder/frame'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { type Build, wheels } from './physics'
import { suits } from '../robot'
export const steel = 0x485e75,
  black = 0x162338,
  rubber = 0x253349,
  snow = 0xf2f8ff,
  orange = 0xff9214,
  cyan = 0x48ffe4
export class Parts {
  geos = new Map<string, T.BufferGeometry>()
  mats = new Map<number, T.Material>()
  geo(key: string, fn: () => T.BufferGeometry) {
    if (!this.geos.has(key)) this.geos.set(key, fn())
    return this.geos.get(key)!
  }
  mat(color: number, lit = true) {
    const id = lit ? color : color + 0x1000000
    if (!this.mats.has(id))
      this.mats.set(
        id,
        lit
          ? new T.MeshPhongMaterial({ color, specular: 0x1d2430, shininess: 22 })
          : new T.MeshBasicMaterial({ color }),
      )
    return this.mats.get(id)!
  }
  add(
    parent: T.Object3D,
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    lit = true,
  ) {
    const mesh = new T.Mesh(g, this.mat(color, lit))
    mesh.position.set(x, y, z)
    mesh.castShadow = lit
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  box(
    p: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    lit = true,
  ) {
    const g = r
      ? this.geo([w, h, d, r].join(), () => new RoundedBoxGeometry(w, h, d, r > 0.2 ? 4 : 1, r))
      : this.geo('cube', () => new T.BoxGeometry())
    const o = this.add(p, g, color, x, y, z, lit)
    if (!r) o.scale.set(w, h, d)
    return o
  }
  cyl(
    p: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    n = 24,
    top = 1,
    lit = true,
  ) {
    const o = this.add(
      p,
      this.geo('c' + n + '/' + top, () => new T.CylinderGeometry(top, 1, 1, n)),
      color,
      x,
      y,
      z,
      lit,
    )
    o.scale.set(r, h, r)
    return o
  }
  sphere(p: T.Object3D, color: number, x: number, y: number, z: number, r: number, n = 16) {
    const o = this.add(
      p,
      this.geo('s' + n, () => new T.SphereGeometry(1, n, Math.max(5, n / 2))),
      color,
      x,
      y,
      z,
    )
    o.scale.setScalar(r)
    return o
  }
  rock(
    p: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    smooth = 0,
  ) {
    const o = this.add(
      p,
      this.geo('r' + smooth, () => new T.DodecahedronGeometry(1, smooth)),
      color,
      x,
      y,
      z,
    )
    o.scale.set(w, h, d)
    return o
  }
  dispose() {
    for (const g of this.geos.values()) g.dispose()
    for (const m of this.mats.values()) m.dispose()
  }
}
export function group(p: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
// Vehicle coordinates: +Z is forward. The hubs rotate around their local X axes.
const tireBlack = 0x131619,
  tread = 0x242629,
  rim = 0x31363a,
  alloy = 0x939ca4,
  edge = 0x606970,
  accent = 0xff630c
export function tire(a: Parts, p: T.Object3D, index: number) {
  const g = group(p)
  const axis = (c: number, x: number, r: number, d: number, n = 32, top = 1) => {
    const m = a.cyl(g, c, x, 0, 0, r, d, n, top)
    m.rotation.z = -Math.PI / 2
    return m
  }
  const offroad = index === 1
  g.scale.setScalar(wheels[index].radius / 0.45)
  axis(tireBlack, 0, 0.411, 0.31)
  for (const s of [-1, 1]) {
    axis(tread, s * 0.157, 0.407, 0.062, 36, s === 1 ? 0.91 : 1.1)
    axis(tireBlack, s * 0.19, 0.367, 0.025)
    axis(rim, s * 0.204, 0.276, 0.022)
    axis(0x0f1113, s * 0.217, 0.243, 0.014)
    for (let j = 0; j < 10; j++) {
      const k = (j * Math.PI) / 5
      const bolt = axis(alloy, s * 0.223, 0.012, 0.012, 6)
      bolt.position.y = 0.259 * Math.sin(k)
      bolt.position.z = 0.259 * Math.cos(k)
      const spoke = a.box(
        g,
        rim,
        s * 0.226,
        0.174 * Math.sin(k),
        0.174 * Math.cos(k),
        0.03,
        0.047,
        0.141,
      )
      spoke.rotation.x = -k + 0.13
    }
    axis(edge, s * 0.234, 0.119, 0.043, 10)
    axis(rim, s * 0.26, 0.088, 0.028, 10)
    axis(tireBlack, s * 0.28, 0.053, 0.022, 8)
    axis(edge, s * 0.295, 0.026, 0.014, 6)
  }
  const steps = offroad ? 14 : 22
  for (let i = 0; i < steps; i++) {
    const frame = group(g)
    frame.rotation.x = (i * 2 * Math.PI) / steps
    for (const side of [-1, 1]) {
      const lug = a.box(
        frame,
        tread,
        side * 0.135,
        0.409,
        0,
        offroad ? 0.205 : 0.141,
        0.078,
        offroad ? 0.122 : 0.076,
      )
      lug.rotation.y = side * 0.28
      if (index === 2) a.cyl(frame, alloy, side * 0.135, 0.452, 0, 0.021, 0.035, 6)
    }
    const mid = a.box(frame, tread, 0, 0.429, 0, 0.112, 0.042, offroad ? 0.123 : 0.075)
    mid.rotation.y = i % 2 ? 0.25 : -0.25
    mid.position.z = 0.043
  }
  return g
}
export function motor(a: Parts, p: T.Object3D, id: number) {
  const g = group(p)
  a.cyl(g, steel, 0, 0.41, 0, 0.22, 0.82, 24).rotation.z = Math.PI / 2
  const paint = [orange, 0x16caca, 0xf16147][id]
  for (let i = -3; i <= 3; i++)
    a.cyl(g, i % 2 ? paint : black, i * 0.09, 0.41, 0, 0.275, 0.07).rotation.z = Math.PI / 2
  for (const s of [-1, 1]) {
    a.cyl(g, black, s * 0.4, 0.41, 0, 0.17, 0.12).rotation.z = Math.PI / 2
    a.cyl(g, 0xacbfd0, s * 0.53, 0.41, 0, 0.08, 0.17).rotation.z = Math.PI / 2
  }
  return g
}
export function sensor(a: Parts, p: T.Object3D, id: number) {
  const g = group(p)
  a.box(g, black, 0, 0, 0, 0.64, 0.25, 0.23, 0.08)
  if (id === 2) {
    a.cyl(g, black, 0, 0.18, 0, 0.23, 0.22)
    a.cyl(g, cyan, 0, 0.21, 0, 0.237, 0.06, 24, 1, false)
    a.cyl(g, snow, 0, 0.3, 0, 0.218, 0.05)
  } else
    for (const s of id === 0 ? [0] : [-1, 1]) {
      a.cyl(g, steel, s * 0.16, 0, 0.111, 0.106, 0.08).rotation.x = Math.PI / 2
      a.cyl(g, id === 0 ? orange : cyan, s * 0.16, 0, 0.16, 0.066, 0.03, 16, 1, false).rotation.x =
        Math.PI / 2
    }
  return g
}
export function rover(a: Parts, root: T.Group, build: Build, suit: number, frame?: Frame) {
  const deck = group(root),
    shell = group(deck),
    turret = group(frame ? root : shell)
  const tires: T.Group[] = []
  const box = a.box.bind(a),
    cyl = a.cyl.bind(a)
  const paint = suit ? new T.Color(suits[suit].colors[1]).getHex() : accent
  const lift = wheels[build.wheel].radius - 0.45
  const track = frame ? frame.track / 98 : 1.07
  const underbody = frame ? group(root) : deck
  if (frame) {
    deck.scale.set(frame.width / (1.42 * 49), 1, frame.length / (2.7 * 49))
    const pivot = group(root, -frame.right / 49, 0, frame.forward / 49)
    pivot.rotation.y = (-frame.yaw * Math.PI) / 180
    pivot.add(turret)
    turret.position.z = -0.31
    if (frame.count === 2) {
      for (const end of [-1, 1]) {
        const z = (end * frame.length) / 140
        cyl(underbody, rim, 0, 0.268, z, 0.125, 0.22)
        a.sphere(underbody, tireBlack, 0, 0.135 - lift / 2, z, 0.135 + lift / 2)
      }
    }
  }
  const drive = motor(a, deck, build.motor)
  drive.position.z = -0.76
  const rod = (parent: T.Group, from: number[], to: number[], r: number, c: number) => {
    const v = new T.Vector3(...to).sub(new T.Vector3(...from))
    const m = cyl(parent, c, 0, 0, 0, r, v.length(), 10)
    m.position.set(...(from as [number, number, number])).addScaledVector(v, 0.5)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())
  }
  box(deck, tireBlack, 0, 0.472, 0, 1.08, 0.36, 2.16, 0.045)
  box(deck, rim, 0, 0.627, 0, 1.25, 0.22, 2.53, 0.055)
  box(shell, edge, 0, 0.849, 0, 1.37, 0.36, 2.52, 0.054)
  box(shell, rim, 0, 1.018, 0, 1.42, 0.112, 2.7, 0.03)
  box(shell, alloy, 0, 1.094, 0, 1.35, 0.066, 2.63, 0.028)
  for (const s of [-1, 1]) {
    for (const axle of frame ? axles(frame) : [-41.65, 41.65]) {
      const z = axle / 49
      const w = tire(a, root, build.wheel)
      w.position.set(track * s, 0.45 + lift, z)
      tires.push(w)
      const inner = deck.scale.x * 0.43,
        outer = track - 0.1
      for (const dz of [-0.145, 0.145]) {
        rod(underbody, [s * inner, 0.354, z + dz], [s * outer, 0.42, z], 0.049, rim)
        rod(underbody, [s * (inner + 0.05), 0.564, z + dz], [s * outer, 0.52, z], 0.031, edge)
      }
      const strut = group(underbody, s * (track - 0.354), 0.673, z + 0.1 * Math.sign(z))
      strut.rotation.z = s * 0.48
      cyl(strut, edge, 0, 0, 0, 0.052, 0.6, 14)
      for (let j = -4; j <= 4; j++)
        cyl(strut, j % 2 ? rim : paint, 0, j * 0.042, 0, 0.078, 0.024, 16)
      for (const end of [-1, 1]) cyl(strut, tireBlack, 0, end * 0.228, 0, 0.081, 0.056, 12)
    }
    for (const f of [-1, 1]) {
      const plate = box(shell, alloy, s * 0.626, 1.072, f * 0.93, 0.19, 0.087, 0.72, 0.014)
      plate.rotation.z = -s * 0.18
      for (const u of [-1, 1])
        cyl(shell, rim, s * 0.637, 1.123, f * 0.93 + u * 0.258, 0.026, 0.015, 6)
      box(shell, tireBlack, s * 0.458, 1.14, f * 0.772, 0.054, 0.075, 0.253, 0.015)
      box(shell, edge, s * 0.458, 1.14, f * 0.772, 0.06, 0.049, 0.127)
    }
    box(shell, paint, s * 0.693, 0.858, -0.221, 0.053, 0.381, 1.448, 0.024)
    for (const z of [-0.86, -0.3, 0.42])
      for (const y of [0.723, 1.004]) {
        cyl(shell, rim, s * 0.726, y, z, 0.021, 0.02, 6).rotation.z = Math.PI / 2
      }
    for (let j = 0; j < 8; j++)
      box(shell, tireBlack, s * 0.699, 0.857, 0.555 + j * 0.043, 0.035, 0.234, 0.022)
    box(shell, alloy, 0, 0.951, s * 1.291, 1.39, 0.27, 0.194, 0.048)
    for (const u of [-1, 1]) {
      box(shell, tireBlack, u * 0.413, 0.957, s * 1.387, 0.356, 0.084, 0.02, 0.009)
      box(
        shell,
        s === 1 ? 0xffedc6 : 0xff461b,
        u * 0.413,
        0.957,
        s * 1.401,
        0.293,
        0.036,
        0.012,
        0.004,
        false,
      )
      box(deck, tireBlack, u * 0.367, 0.544, s * 1.272, 0.148, 0.102, 0.106, 0.014)
      const loop = a.add(deck, paintLoop(a), accent, u * 0.367, 0.494, s * 1.347)
      loop.rotation.x = -0.15 * s
      cyl(deck, alloy, u * 0.367, 0.55, s * 1.342, 0.025, 0.18, 8).rotation.z = Math.PI / 2
    }
    cyl(shell, rim, s * 0.564, 1.167, -1.106, 0.061, 0.102)
    cyl(shell, tireBlack, s * 0.564, 1.466, -1.106, 0.016, 0.56, 10, 0.7)
    for (let n = 0; n < 8; n++)
      box(shell, edge, s * 0.461, 1.128, -0.58 + n * 0.065, 0.22, 0.021, 0.036)
    // Recessed fasteners and a geometric R-01 stencil on each removable panel.
    const label = group(shell, s * 0.723, 0.867, -0.202)
    label.rotation.y = (s * Math.PI) / 2
    const stencil = [
      '1100000010001',
      '1010000101011',
      '1100110101001',
      '1010000101001',
      '1010000010001',
    ]
    stencil.forEach((line, y) =>
      [...line].forEach((bit, x) => {
        if (bit === '1')
          box(label, tireBlack, (x - 6) * 0.026, (2 - y) * 0.027, 0, 0.026, 0.027, 0.005)
      }),
    )
  }
  box(shell, edge, 0, 1.13, -0.31, 0.545, 0.04, 0.65, 0.009)
  for (let j = 0; j < 9; j++) box(shell, tireBlack, 0, 1.15, -0.56 + j * 0.062, 0.463, 0.026, 0.032)
  const lens = group(shell),
    led = group(shell)
  box(lens, tireBlack, 0, 0.954, 1.39, 0.145, 0.145, 0.033, 0.013)
  for (const [r, z, c] of [
    [0.055, 1.409, rim],
    [0.04, 1.416, 0x0a1118],
    [0.021, 1.427, 0x284664],
  ])
    cyl(lens, c, 0, 0.955, z, r, 0.016).rotation.x = Math.PI / 2
  box(led, tireBlack, 0, 0.964, 1.39, 0.41, 0.177, 0.032, 0.013)
  for (const s of [-1, 1])
    box(led, cyan, 0.118 * s, 0.984, 1.411, 0.026, 0.076, 0.012, 0.005, false)
  for (let j = -3; j <= 3; j++)
    box(led, cyan, j * 0.015, 0.924 + j * j * 0.002, 1.412, 0.017, 0.012, 0.012, 0, false)
  const scan = sensor(a, shell, build.sensor)
  scan.scale.setScalar(0.48)
  scan.position.set(0, 0.724, 1.295)
  const height = 0.145 + 0.051 * build.sensor
  for (const [r, y, h, c] of [
    [0.253, 1.153, 0.053, rim],
    [0.204, 1.21, 0.076, tireBlack],
    [0.242, 1.264, 0.039, edge],
    [0.152, 1.31, 0.058, alloy],
    [0.146, 1.34 + height / 2, height, 0x10171a],
    [0.151, 1.354 + height, 0.03, alloy],
    [0.136, 1.374 + height, 0.01, rim],
  ]) {
    cyl(turret, c, 0, y, 0.31, r, h, 36)
  }
  box(turret, 0x7adbce, 0, 1.367, 0.458, 0.07, 0.013, 0.007, 0, false)
  function update(spin: number, t: number, split: number, friendly = false) {
    deck.position.y = lift
    underbody.position.y = lift
    shell.position.y = split * 0.428
    turret.position.y = frame ? lift + split * 0.81 : split * 0.38
    drive.position.z = -0.76 - split * 0.917
    scan.position.z = 1.295 + split * 0.454
    lens.visible = !friendly
    led.visible = friendly
    led.scale.y = 0.99 + 0.01 * Math.sin(t * 2)
    for (const w of tires) {
      w.rotation.x = spin
      w.position.x = Math.sign(w.position.x) * (track + split * 0.57)
    }
  }
  return { tires, update }
}
function paintLoop(a: Parts) {
  return a.geo('tow-loop', () => new T.TorusGeometry(0.069, 0.018, 7, 18))
}
// Static copies of a mesh share a draw call. Moving joints keep their own transforms.
export function batchStatic(root: T.Group, moving: T.Group[] = []) {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const buckets = new Map<string, T.Mesh[]>()
  function collect(o: T.Object3D) {
    if (moving.includes(o as T.Group)) return
    if (o instanceof T.Mesh && !o.material.transparent) {
      const k = o.geometry.id + '/' + o.material.id
      const bucket = buckets.get(k) ?? []
      bucket.push(o)
      buckets.set(k, bucket)
    }
    for (const child of o.children) collect(child)
  }
  collect(root)
  for (const items of buckets.values()) {
    if (items.length < 3) continue
    const first = items[0]
    const inst = new T.InstancedMesh(first.geometry, first.material, items.length)
    inst.castShadow = first.castShadow
    inst.receiveShadow = first.receiveShadow
    items.forEach((item, i) => {
      inst.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inverse, item.matrixWorld))
      item.removeFromParent()
    })
    root.add(inst)
  }
}
export function disposeBatches(root: T.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof T.InstancedMesh) obj.dispose()
  })
}
