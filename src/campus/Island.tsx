import { useLayoutEffect, useRef } from 'react'
import * as T from 'three'
import {
  group,
  Parts,
  black,
  orange,
  snow,
  rover,
  batchStatic,
  disposeBatches,
} from '../drive/models'
import { createRenderer } from '../drive/render'
import { width, height, x, z, range, scan, type Project, type State } from '../platform/delivery'

const navy = 0x204367,
  cream = 0xfff4c7
function environment(a: Parts, parent: T.Group) {
  const box = a.box.bind(a),
    cyl = a.cyl.bind(a),
    rock = a.rock.bind(a)
  // Shallow water, sand and raised turf around the tiled test field.
  box(parent, 0x31b7eb, 0, -1.14, 0, 110, 0.1, 100)
  let seed = 441
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 450; i++) {
    const xx = rand() * 36 - 18,
      zz = rand() * 32 - 16
    if (Math.abs(xx) < 6 && Math.abs(zz) < 5) continue
    box(
      parent,
      i % 4 ? 0x9aeaff : 0x39b7dd,
      xx,
      -1.075,
      zz,
      0.12 + rand() * 0.65,
      0.014,
      0.025 + rand() * 0.055,
    )
  }
  for (const [color, y, w, h, d, r] of [
    [0x31a9ce, -1.044, 14.44, 0.1, 12.32, 0.04],
    [0xffce78, -0.87, 14.1, 0.47, 12, 0.22],
    [0xb47b46, -0.52, 13.7, 0.45, 11.58, 0.18],
    [0x70c542, -0.285, 13.85, 0.3, 11.73, 0.14],
    [0x91d85a, -0.157, 13.65, 0.13, 11.54, 0.06],
    [0x8ca9b6, -0.09, 11.14, 0.125, 9.14, 0.05],
  ])
    box(parent, color, 0, y, 0, w, h, d, r)
  for (let i = 0; i < width * height; i++) {
    box(
      parent,
      (x(i) + z(i)) % 2 ? 0xdee8e7 : 0xe9efeb,
      x(i) - 5,
      -0.045,
      z(i) - 4,
      0.976,
      0.09,
      0.976,
      0.032,
    )
  }
  for (let n = -5; n <= 5; n++)
    for (let k = -4; k <= 4; k++) {
      if ((n + k) % 3 === 0) cyl(parent, 0xb3c9ce, n + 0.39, 0.002, k + 0.39, 0.027, 0.005, 6)
    }
  function tree(px: number, pz: number, h: number) {
    const g = group(parent, px, -0.1, pz)
    g.scale.setScalar(h)
    cyl(g, 0x835441, 0, 0.19, 0, 0.095, 0.48, 7)
    for (let i = 0; i < 3; i++)
      cyl(
        g,
        [0x117a5b, 0x09a963, 0x54cf5c][i],
        0,
        0.51 + i * 0.29,
        0,
        0.435 - i * 0.069,
        0.66,
        8,
        0.06,
      )
  }
  function bush(px: number, pz: number, r: number) {
    rock(parent, 0x4da54c, px, -0.09, pz, r, r * 0.97, r)
    rock(parent, 0xb7e548, px + 0.15, 0.025, pz + 0.09, r * 0.7, r * 0.73, r * 0.72)
  }
  for (let j = 0; j < 2; j++) {
    const sign = j ? 1 : -1
    for (let i = -5; i <= 5; i++) {
      const px = sign * (6.06 + rand() * 0.28)
      if ((i + j) % 3 === 0) tree(px, i, 1.15 + rand() * 0.46)
      else if (i % 2) bush(px, i, 0.3 + rand() * 0.27)
      else rock(parent, 0x94aab3, px, -0.16, i, 0.42, 0.52, 0.4)
    }
    for (let i = -5; i <= 5; i += 2) {
      box(parent, snow, i, 0.03, sign * 4.82, 1.89, 0.18, 0.13)
      for (const m of [-0.88, 0.88]) {
        box(parent, navy, i + m, 0.07, sign * 4.82, 0.136, 0.37, 0.16)
        box(parent, orange, i + m, 0.27, sign * 4.82, 0.15, 0.09, 0.18)
      }
    }
    for (let i = 0; i < 28; i++) {
      const px = rand() * 11 - 5.5,
        pz = sign * (5.1 + rand() * 0.44)
      if (i % 3 === 0) bush(px, pz, 0.13 + rand() * 0.23)
      else
        for (let t = 0; t < 3; t++)
          rock(
            parent,
            t ? 0xffed57 : snow,
            px + t * 0.1,
            -0.012,
            pz + rand() * 0.1,
            0.074,
            0.088,
            0.084,
          )
    }
  }
  // Moored launch and its striped canopy.
  const boat = group(parent, -2.5, -0.95, -7.4)
  boat.rotation.y = -0.28
  box(boat, navy, 0, 0.02, 0, 2.35, 0.25, 1.03, 0.12)
  box(boat, snow, 0, 0.2, 0, 2.31, 0.2, 1, 0.09)
  box(boat, 0xf8b647, 0, 0.33, 0, 1.98, 0.08, 0.79, 0.03)
  box(boat, 0x207198, -0.22, 0.55, 0, 1.02, 0.44, 0.76, 0.06)
  for (let j = -2; j <= 2; j++)
    box(boat, j % 2 ? snow : 0xf45230, -0.2 + j * 0.235, 0.81, 0, 0.235, 0.13, 0.91, 0.025)
  for (let j = 0; j < 4; j++)
    box(boat, snow, -1.6 - 0.28 * j, -0.095, j % 2 ? 0.3 : -0.3, 0.42, 0.012, 0.065)
  // Lighthouse, floating buoys and two outlying tree islets.
  for (const sign of [-1, 1]) {
    const g = group(parent, sign * 8.28, -0.99, sign > 0 ? -5.5 : 3.25)
    cyl(g, 0xffcf76, 0, 0.16, 0, 1.23, 0.46, 12, 0.86)
    cyl(g, 0x82ca49, 0, 0.41, 0, 1.07, 0.2, 12, 0.94)
    if (sign > 0) {
      for (let j = 0; j < 4; j++)
        cyl(g, j % 2 ? 0xff603b : snow, 0, 0.75 + j * 0.51, 0, 0.59 - j * 0.055, 0.52, 12, 0.9)
      cyl(g, navy, 0, 2.57, 0, 0.58, 0.15, 12)
      cyl(g, 0xffe259, 0, 2.93, 0, 0.34, 0.6, 10)
      cyl(g, 0xfb4a33, 0, 3.37, 0, 0.58, 0.45, 10, 0)
    } else {
      tree(-8.55, 3.2, 1.46)
      bush(-8, 3.55, 0.55)
    }
    for (let i = 0; i < 5; i++) {
      const buoy = group(parent, sign * (7.7 + rand() * 3.4), -1.02, rand() * 15 - 7.5)
      cyl(buoy, 0xf65130, 0, 0.1, 0, 0.215, 0.23, 10, 0.8)
      cyl(buoy, snow, 0, 0.26, 0, 0.138, 0.11, 10)
      cyl(buoy, 0xfa512c, 0, 0.37, 0, 0.13, 0.14, 10, 0.66)
    }
  }
}
function parcel(a: Parts, g: T.Group) {
  a.box(g, 0xff6a0e, 0, 0, 0, 0.66, 0.6, 0.65, 0.044)
  a.box(g, 0xffc634, 0, 0.245, 0, 0.69, 0.15, 0.68, 0.03)
  for (const d of [0, 1])
    a.box(g, cream, 0, 0.012, 0, d ? 0.71 : 0.133, 0.635, d ? 0.127 : 0.71, 0.015)
  a.box(g, 0xfa4f26, 0.2, -0.051, 0.34, 0.164, 0.13, 0.029)
}
function wall(a: Parts, p: T.Group, i: number) {
  const g = group(p, x(i) - 5, 0, z(i) - 4)
  if (i % 4 === 0 || i % 7 === 0) {
    a.box(g, 0x93603f, 0, 0.33, 0, 0.89, 0.66, 0.89, 0.035)
    for (const side of [-1, 1]) {
      for (const y of [0.1, 0.598]) a.box(g, 0xf5ab54, 0, y, 0, 0.94, 0.145, 0.94, 0.02)
      for (const j of [-1, 1]) a.box(g, 0xe89649, side * 0.382, 0.36, j * 0.382, 0.14, 0.42, 0.14)
      a.box(g, 0xf5b265, 0, 0.35, side * 0.448, 0.71, 0.106, 0.04).rotation.z = 0.4
    }
    a.box(g, 0xffca71, 0, 0.674, 0, 0.78, 0.025, 0.74)
    a.box(g, 0xc9813f, 0, 0.702, 0, 0.127, 0.04, 0.832).rotation.y = 0.81
  } else {
    a.box(g, 0x457077, 0, 0.127, 0, 0.96, 0.235, 0.96, 0.06)
    a.box(g, 0x228860, 0, 0.302, 0, 0.91, 0.326, 0.92, 0.12)
    a.box(g, i % 3 ? 0x60bc3d : 0x8ecb33, 0, 0.5, 0, 0.937, 0.4, 0.932, 0.155)
    for (let m = 0; m < 4; m++)
      a.rock(
        g,
        m === 1 ? 0xffef82 : 0xb0e555,
        Math.sin(m * i) * 0.28,
        0.7,
        Math.cos(m * 3 + i) * 0.24,
        0.082,
        0.049,
        0.08,
      )
  }
}
type Props = {
  friendly: boolean
  project: Project
  state: State
  path: State[]
  sensors: boolean
  editing: boolean
  pick: (n: number) => void
  reduced: boolean
  duration: number
}
export function Island(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  useLayoutEffect(() => {
    const el = canvas.current!,
      renderer = createRenderer(el),
      scene = new T.Scene(),
      a = new Parts()
    const camera = new T.PerspectiveCamera(26, 1, 0.1, 110)
    scene.add(new T.HemisphereLight(0xffffff, 0xd6d3ff, 1.79))
    const sun = new T.DirectionalLight(0xfff3d9, 2.04)
    sun.position.set(-6, 11, 4)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(1536)
    Object.assign(sun.shadow.camera, {
      left: -11,
      right: 11,
      bottom: -11,
      top: 11,
      far: 38,
      near: 1,
    })
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.014
    scene.add(sun)
    const scenery = group(scene)
    environment(a, scenery)
    if (renderer.gpu) batchStatic(scenery)
    const barriers = group(scene)
    const goal = group(scene),
      gift = group(scene),
      vehicle = group(scene)
    for (const [r, h, c] of [
      [0.51, 0.04, navy],
      [0.46, 0.08, 0x00b497],
      [0.35, 0.09, snow],
      [0.274, 0.1, 0x11d2b9],
    ])
      a.cyl(goal, c, 0, h, 0, r, 0.026, 32)
    a.cyl(goal, navy, -0.21, 0.74, 0, 0.045, 1.42, 10)
    a.sphere(goal, 0xffd638, -0.21, 1.47, 0, 0.074)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++)
        a.box(
          goal,
          (i + j) % 2 ? snow : black,
          -0.13 + i * 0.141,
          1.06 + j * 0.126,
          0.04 * Math.sin(i * 1.2),
          0.145,
          0.13,
          0.065,
        )
    parcel(a, gift)
    const pad = group(scene)
    a.cyl(pad, orange, 0, 0.027, 0, 0.495, 0.04, 32)
    a.cyl(pad, cream, 0, 0.047, 0, 0.422, 0.004, 32)
    const pointer = group(scene)
    a.cyl(pointer, 0xff521e, 0, 0, 0, 0.214, 0.31, 4, 0, false).rotation.z = Math.PI
    const { robot: r } = latest.current.project
    const model = rover(a, vehicle, r, r.suit)
    vehicle.scale.setScalar(0.377)
    if (renderer.gpu) for (const tire of model.tires) batchStatic(tire)
    const trails = Array.from({ length: width * height }, (_, i) =>
      a.cyl(scene, 0x00ab9c, x(i) - 5, 0.026, z(i) - 4, 0.105, 0.034, 12, 1, false),
    )
    const rays = Array.from({ length: 16 }, () =>
      a.box(scene, 0x3ad6ee, 0, 0.035, 0, 0.84, 0.015, 0.84, 0.006, false),
    )
    const raycaster = new T.Raycaster(),
      plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
    function click(e: MouseEvent) {
      if (!latest.current.editing) return
      const b = el.getBoundingClientRect(),
        point = new T.Vector3()
      raycaster.setFromCamera(
        new T.Vector2(
          ((e.clientX - b.left) * 2) / b.width - 1,
          1 - ((e.clientY - b.top) * 2) / b.height,
        ),
        camera,
      )
      if (!raycaster.ray.intersectPlane(plane, point)) return
      const col = Math.round(point.x) + 5,
        row = Math.round(point.z) + 4
      if (col >= 0 && col < width && row >= 0 && row < height)
        latest.current.pick(col + row * width)
    }
    el.addEventListener('click', click)
    let dirty = true
    function resize() {
      const w = el.clientWidth,
        h = el.clientHeight
      if (!w || !h) return
      const ratio = Math.min(
        renderer.gpu ? Math.min(1.65, devicePixelRatio) : 1.32,
        Math.sqrt((renderer.gpu ? 2250000 : 1050000) / (w * h)),
      )
      renderer.size(Math.round(w * ratio), Math.round(h * ratio))
      const size = Math.max(14.95, ((w < 520 ? 15.7 : 17.25) * h) / w)
      camera.aspect = w / h
      camera.position.set(0, size * 1.84, size * 1.14)
      camera.lookAt(0, 0, 0)
      camera.setViewOffset(w, h, 0, h * 0.032, w, h)
      camera.updateProjectionMatrix()
      dirty = true
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()
    let frame = 0,
      seen: Props | undefined,
      old = 0,
      started = 0,
      from = new T.Vector3(),
      fromAngle = 0,
      angle = 0,
      spin = 0,
      baseSpin = 0
    function draw(now: number) {
      frame = requestAnimationFrame(draw)
      const p = latest.current,
        { world: w } = p.project
      const { cell, cargo, dir } = p.state
      if (
        !dirty &&
        p === seen &&
        now - started > p.duration + 90 &&
        (p.reduced || !renderer.gpu || now - old < 90)
      )
        return
      if (!dirty && seen === p && now - old < 27) return
      old = now
      dirty = false
      if (seen?.project.world !== w) {
        disposeBatches(barriers)
        barriers.clear()
        for (const i of w.blocks) wall(a, barriers, i)
        if (renderer.gpu) batchStatic(barriers)
        goal.position.set(x(w.dock) - 5, 0, z(w.dock) - 4)
        gift.position.set(x(w.parcel) - 5, 0.47, z(w.parcel) - 4)
        pad.position.set(gift.position.x, 0, gift.position.z)
      }
      if (p !== seen) {
        const lit = p.sensors ? scan(w, cell, range(r)) : []
        rays.forEach((m, i) => {
          m.visible = i < lit.length
          if (m.visible) {
            m.position.set(x(lit[i]) - 5, 0.038, z(lit[i]) - 4)
            m.material = a.mat(w.blocks.includes(lit[i]) ? 0xff5346 : 0x43d9ee, false)
            m.position.y = w.blocks.includes(lit[i]) ? 0.74 : 0.038
          }
        })
        const dots = new Set(p.path.map((v) => v.cell))
        trails.forEach((m, i) => (m.visible = dots.has(i)))
      }
      const tx = x(cell) - 5,
        tz = z(cell) - 4
      if (seen?.state.cell !== cell || seen?.state.dir !== dir || seen?.project.world !== w) {
        started = now
        if (!seen || p.reduced || p.editing || p.duration === 0) vehicle.position.set(tx, 0.026, tz)
        from = vehicle.position.clone()
        fromAngle = vehicle.rotation.y
        const delta = ((2 - dir) * Math.PI) / 2 - fromAngle
        angle = fromAngle + Math.atan2(Math.sin(delta), Math.cos(delta))
        baseSpin = spin
      }
      seen = p
      const time = p.reduced ? 0 : now * 0.001
      const u = p.reduced || !p.duration ? 1 : Math.min(1, (now - started) / p.duration)
      vehicle.rotation.y = fromAngle + (angle - fromAngle) * Math.min(1, u * 3)
      const f = u * u * (3 - 2 * u)
      vehicle.position.set(from.x + (tx - from.x) * f, 0.026, from.z + (tz - from.z) * f)
      spin = baseSpin + Math.hypot(tx - from.x, tz - from.z) * f * 6
      model.update(spin, time, 0, p.friendly)
      if (cargo) {
        gift.scale.setScalar(0.53)
        gift.position.set(vehicle.position.x, 1.15, vehicle.position.z)
      } else {
        gift.scale.setScalar(1)
        gift.position.set(pad.position.x, 0.49 + 0.043 * Math.sin(time * 3), pad.position.z)
      }
      gift.visible = !p.state.delivered
      pointer.position.set(
        cargo ? goal.position.x : pad.position.x,
        (cargo ? 1.98 : 1.5) + 0.087 * Math.sin(time * 3.6),
        cargo ? goal.position.z : pad.position.z,
      )
      pointer.visible = !p.state.delivered
      renderer.render(scene, camera)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      el.removeEventListener('click', click)
      sun.shadow.dispose()
      disposeBatches(scene)
      a.dispose()
      renderer.dispose()
    }
  }, [props.project.robot])
  return (
    <canvas
      ref={canvas}
      className="vista"
      aria-label="3D 배송 캠퍼스. 금색 상자를 집어 체크 깃발로 운반하세요."
    />
  )
}
