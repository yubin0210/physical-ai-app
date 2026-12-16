import * as T from 'three'
import { Parts, group, batchStatic, disposeBatches, rover } from '../drive/models'
import { createRenderer } from '../drive/render'
import { shade } from '../drive/world'
import type { Machine } from '../builder/frame'
import { wheels } from '../drive/physics'
import type { Design, World } from '../platform/delivery'
import { center, W, H, radius, radians, compass, type Sample } from './motion'

export function field(
  el: HTMLCanvasElement,
  w: World,
  b: Design & Machine,
  friendly: boolean,
  cardinal = false,
) {
  const renderer = createRenderer(el),
    scene = new T.Scene(),
    a = new Parts()
  const cam = new T.PerspectiveCamera(42, 1, 0.05, 120)
  const stage = group(scene),
    ground = 0x353e48,
    orange = 0xff752d,
    mint = 0x67fada
  const key = new T.DirectionalLight(0xffefd5, 2.1)
  key.position.set(6, 22, 20)
  key.target.position.set(W / 2, 0, H / 2)
  if (renderer.gpu) {
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, {
      left: -22,
      right: 22,
      bottom: -22,
      top: 22,
      near: 1,
      far: 58,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = 0.025
    key.shadow.bias = -0.0003
  }
  scene.add(new T.HemisphereLight(0xe9f6ff, 0x819ac4, 1.65), key, key.target)
  const rim = new T.DirectionalLight(0xb4dfff, 1.1)
  rim.position.set(8, 6, -10)
  scene.add(rim)
  a.box(stage, 0x161d25, W / 2, -0.6, H / 2, 100, 0.5, 100)
  a.box(stage, ground, W / 2, -0.2, H / 2, W, 0.4, H)
  for (const [len, depth, angle] of [
    [W, H, 0],
    [H, W, Math.PI / 2],
  ]) {
    const g = group(stage, W / 2, 0, H / 2)
    g.rotation.y = angle
    for (let i = 0; i <= len; i++) {
      a.box(
        g,
        i % 3 ? 0x47515c : 0x626e78,
        i - len / 2,
        0.003,
        0,
        i % 3 ? 0.012 : 0.028,
        0.004,
        depth,
      )
    }
    for (const sign of [-1, 1]) {
      const z = sign * (depth / 2 + 0.1)
      a.box(g, 0x202833, 0, 0.13, z, len + 0.4, 0.4, 0.2)
      a.box(g, orange, 0, 0.34, z, len + 0.4, 0.02, 0.1, 0, false)
      for (let i = 1; i < len; i += 1.5)
        a.box(g, 0xbac7ce, i - len / 2, 0.01, z - sign * 0.29, 0.48, 0.01, 0.06)
    }
  }
  for (const id of w.blocks) {
    const [x, z] = center(id),
      g = group(stage, x, 0, z)
    a.box(g, 0x202831, 0, 0.48, 0, 2.97, 0.96, 2.97, 0.07)
    a.box(g, 0x586672, 0, 0.61, 0, 2.92, 0.89, 2.92, 0.08)
    a.box(g, 0x788793, 0, 1.05, 0, 2.74, 0.08, 2.74, 0.03)
    a.box(g, 0x3b4956, 0, 1.09, 0, 2.46, 0.03, 2.46)
    for (const side of [-1, 1]) {
      a.box(g, orange, 0, 0.83, 1.471 * side, 2.78, 0.105, 0.025)
      a.box(g, orange, 1.471 * side, 0.83, 0, 0.025, 0.105, 2.78)
      for (const end of [-1, 1]) {
        a.box(g, 0x27323e, 1.31 * side, 0.6, 1.31 * end, 0.34, 1, 0.34, 0.04)
        a.box(g, orange, 1.31 * side, 1.11, 1.31 * end, 0.25, 0.035, 0.25)
      }
    }
    for (let j = -2; j <= 2; j++) a.box(g, 0x63717c, 0, 1.11, j * 0.38, 1.92, 0.04, 0.12, 0.02)
  }
  const [px, pz] = center(w.parcel),
    parcel = group(scene, px, 0, pz)
  a.box(parcel, 0xffab2f, 0, 0.56, 0, 1.15, 1.12, 1.15, 0.08)
  a.box(parcel, 0xffebbe, 0, 0.56, 0, 0.21, 1.135, 1.16)
  const [dx, dz] = center(w.dock)
  a.cyl(stage, 0x38a994, dx, 0.016, dz, 1.25, 0.036)
  a.cyl(stage, 0xf2ffff, dx, 1, dz, 0.046, 2)
  a.box(stage, mint, dx + 0.49, 1.72, dz, 1, 0.55, 0.08, 0, false)
  const vehicle = group(scene),
    car = group(vehicle)
  const f = b.frame
  const model = rover(a, car, b, b.suit, f)
  car.scale.setScalar(0.49)
  shade(a, vehicle, 0, 0.016, 0, 0.95, 0.89, 0.7)
  if (renderer.gpu) {
    batchStatic(stage)
    for (const tire of model.tires) batchStatic(tire)
  }
  // The software renderer skips triangles that cross the camera plane.
  // Tile large surfaces so the rest of the floor stays visible when turning.
  if (!renderer.gpu)
    stage.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh) || mesh.geometry !== a.geos.get('cube')) return
      const nx = Math.ceil(mesh.scale.x / 3),
        nz = Math.ceil(mesh.scale.z / 3)
      if (nx > 1 || nz > 1)
        mesh.geometry = a.geo('floor-' + nx + '-' + nz, () => new T.BoxGeometry(1, 1, 1, nx, 1, nz))
    })
  const beams = Array.from({ length: cardinal ? 4 : 13 }, (_, i) => {
    const g =
      f && !cardinal
        ? group(
            vehicle,
            -f.right / 100,
            0.7 + 0.025 * b.sensor + 0.49 * (wheels[b.wheel].radius - 0.45),
            f.forward / 100,
          )
        : group(vehicle, 0, 0.29, 0)
    g.rotation.y = radians(90 - i * 15 - (f?.yaw ?? 0))
    const col = i === 6 ? 0xb6fff5 : 0x3cdece
    const line = a.box(g, col, 0, 0, 0, i === 6 ? 0.032 : 0.012, 0.014, 1, 0, false)
    const dot = a.cyl(g, mint, 0, 0, 0, 0.052, 0.04, 12, 1, false)
    return { line, dot, g }
  })
  const trail = Array.from({ length: 100 }, () =>
    a.cyl(scene, orange, 0, 0.027, 0, 0.055, 0.02, 8, 1, false),
  )
  let history: Sample[] = [],
    wide = false,
    scan = true
  function draw() {
    const s = history.at(-1)
    if (!s || !el.clientHeight || !el.clientWidth) return
    const angle = radians(s.angle)
    vehicle.position.set(s.x, 0, s.z)
    vehicle.rotation.y = Math.PI - angle
    model.update(s.travel / (0.49 * wheels[b.wheel].radius), s.tick / 10, 0, friendly)
    for (const wheel of model.tires)
      wheel.rotation.x =
        (wheel.position.x > 0 ? s.leftTravel : s.rightTravel) / (0.49 * wheels[b.wheel].radius)
    parcel.visible = !s.cargo
    const ranges = cardinal ? compass(w, b, s) : s.rays
    beams.forEach(({ line, dot, g }, i) => {
      if (cardinal) g.rotation.y = angle - (i * Math.PI) / 2
      const length = ranges[i]
      line.visible = dot.visible = scan
      line.scale.z = length
      line.position.z = (f && !cardinal ? 0 : radius) + length / 2
      dot.position.z = (f && !cardinal ? 0 : radius) + length
    })
    trail.forEach((dot, i) => {
      const point = history[history.length - 1 - 2 * (i + 1)]
      dot.visible = !!point
      if (point) dot.position.set(point.x, 0.028, point.z)
    })
    cam.aspect = el.clientWidth / el.clientHeight
    if (wide) {
      cam.position.set(W / 2, Math.max(39, 47 / cam.aspect), H / 2 + 0.001)
      cam.lookAt(W / 2, 0, H / 2)
    } else {
      const dirX = Math.sin(angle),
        dirZ = -Math.cos(angle)
      cam.position.set(s.x - dirX * 4.7 - dirZ * 3.6, 5.2, s.z - dirZ * 4.7 + dirX * 3.6)
      cam.lookAt(s.x + dirX * 1.55, 0.27, s.z + dirZ * 1.55)
    }
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
  }
  const observer = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = el
    if (w * h === 0) return
    const ratio = Math.min(1.75, Math.sqrt((renderer.gpu ? 1700000 : 270000) / (w * h)))
    renderer.size(Math.round(w * ratio), Math.round(h * ratio))
    draw()
  })
  observer.observe(el)
  return {
    update(rows: Sample[], top: boolean, show: boolean) {
      history = rows
      wide = top
      scan = show
      draw()
    },
    dispose() {
      observer.disconnect()
      key.shadow.dispose()
      disposeBatches(scene)
      a.dispose()
      renderer.dispose()
    },
  }
}
