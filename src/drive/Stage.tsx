import { useLayoutEffect, useRef, type MutableRefObject } from 'react'
import * as T from 'three'
import { type Build, type Drive, angle, elevation } from './physics'
import { batchStatic, disposeBatches, Parts, group, motor, rover, sensor, tire } from './models'
import { scenery, shade } from './world'
import { createRenderer } from './render'

import { decorate, grid, sensorOverlay, type Arena } from './arena'

type Props = {
  friendly: boolean
  arena?: Arena
  frozen: boolean
  id: number
  build: Build
  suit: number
  split: boolean
  reduced: boolean
  driving: boolean
  view: number
  pose: MutableRefObject<Drive>
  reset: number
  images: (v: string[][]) => void
}
function thumbnails(a: Parts, r: ReturnType<typeof createRenderer>, canvas: HTMLCanvasElement) {
  const camera = new T.PerspectiveCamera(29, 1, 0.05, 12)
  const scene = new T.Scene()
  scene.add(new T.HemisphereLight(0xf8ffff, 0xc2cbe6, 2.05))
  const key = new T.DirectionalLight(0xfff8eb, 2.31)
  key.position.set(-2, 4, 3)
  scene.add(key)
  const rim = new T.DirectionalLight(0xefffff, 1.2)
  rim.position.set(4, 1, -3)
  scene.add(rim)
  r.size(144, 144)
  return [tire, motor, sensor].map((fn, k) =>
    [0, 1, 2].map((i) => {
      const part = fn(a, scene, i)
      part.rotation.y = k === 0 ? -0.84 : -0.53
      const center = [0, 0.41, i === 2 ? 0.11 : 0][k]
      const d = [2.32, 2.67, 1.69][k]
      camera.position.set(0, center + 0.36 * d, d)
      camera.lookAt(0, center, 0)
      r.render(scene, camera)
      const data = canvas.toDataURL()
      scene.remove(part)
      return data
    }),
  )
}
export function Stage(props: Props) {
  const overlay = useRef<HTMLCanvasElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })
  useLayoutEffect(() => {
    const el = canvas.current!
    const renderer = createRenderer(el)
    const a = new Parts()
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(36, 1, 0.06, 100)
    const id = latest.current.id
    const world = scenery(a, scene, id)
    const arena = latest.current.arena
    if (arena) decorate(a, world.pad, world.plants)
    const updateGrid = arena ? grid(a, scene, id, latest.current.build, latest.current.suit) : null
    if (renderer.gpu) {
      for (const root of [world.route, world.plants, world.pad]) batchStatic(root, world.turbines)
    }
    const color = (c: number) => '#' + c.toString(16).padStart(6, '0')
    el.style.background =
      'linear-gradient(' +
      color(world.sky) +
      ',' +
      color(world.haze) +
      ' 42%, ' +
      color(world.haze) +
      ')'
    if (!arena && !el.dataset.thumbs) {
      latest.current.images(thumbnails(a, renderer, el))
      el.dataset.thumbs = 'ready'
    }
    const base = group(scene)
    const shadow = shade(a, base, 0, 0.026, 0, 1.69, 1.45, 0.38)
    const wheels = [-1, 1].flatMap((x) =>
      [-1, 1].map((z) => shade(a, base, x, 0.034, z * 0.85, 0.47, 0.36, 0.66)),
    )
    const vehicle = group(base)
    let assembly: ReturnType<typeof rover>
    let design = '',
      width = 1,
      height = 1,
      split = 0,
      drag = false,
      frame = 0,
      old = -1000
    let rotate = 0.66,
      tilt = 0,
      lastX = 0,
      lastY = 0,
      reset = 0
    let dirty = true
    let fast = false
    function resize() {
      width = el.clientWidth
      height = el.clientHeight
      const ratio = renderer.gpu
        ? Math.min(window.devicePixelRatio, 1.8, Math.sqrt(2450000 / (width * height)))
        : Math.min(1.5, Math.sqrt((fast ? 248000 : 1250000) / (width * height)))
      if (width && height) renderer.size(Math.round(width * ratio), Math.round(height * ratio))
      dirty = true
    }
    function down(e: PointerEvent) {
      if (latest.current.driving || (arena && latest.current.view >= 2)) return
      el.setPointerCapture(e.pointerId)
      drag = true
      lastX = e.clientX
      lastY = e.clientY
    }
    function move(e: PointerEvent) {
      if (!drag) return
      rotate += (e.clientX - lastX) * 0.013
      tilt = Math.max(-0.12, Math.min(0.58, tilt + (e.clientY - lastY) * 0.006))
      lastX = e.clientX
      lastY = e.clientY
      dirty = true
    }
    function up() {
      drag = false
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('lostpointercapture', up)
    resize()
    let seen: Props | undefined
    function update(now: number) {
      frame = requestAnimationFrame(update)
      const p = latest.current
      if (!height || !width) return
      if (!dirty && seen === p && p.frozen) return
      const dist = Number(!p.driving && p.split) - split
      const key = [p.build.wheel, p.build.motor, p.build.sensor, p.suit].join()
      const busy = p.driving || drag || Math.abs(dist) > 0.005
      if (!renderer.gpu && fast !== busy) {
        fast = busy
        resize()
      }
      if (
        !dirty &&
        seen === p &&
        Math.abs(dist) < 0.005 &&
        !p.driving &&
        (p.reduced || !renderer.gpu || now - old < 35)
      )
        return
      if (key !== design) {
        disposeBatches(vehicle)
        vehicle.clear()
        assembly = rover(a, vehicle, p.build, p.suit)
        if (renderer.gpu) for (const t of assembly.tires) batchStatic(t)
        design = key
      }
      if (reset !== p.reset) {
        reset = p.reset
        rotate = 0.66
        tilt = 0
      }
      split += dist * (p.reduced ? 1 : 1 - Math.exp(-Math.min(110, now - old) * 0.011))
      old = now
      dirty = false
      seen = p
      const s = p.pose.current,
        t = p.reduced ? 0 : now * 0.001
      world.turbines.forEach((g, i) => (g.rotation.z = t * 0.48 + i * 0.79))
      const riders = p.arena?.agents
      const race = !!p.arena?.rival
      const onboard = p.view >= 2 && (p.driving || !!p.arena)
      const road = p.driving || onboard
      if (p.arena) updateGrid?.(p.arena, t)
      world.pad.visible = world.plants.visible = world.meadow.visible = !road
      world.route.visible = road
      world.route.scale.z = riders ? 3.75 : 1
      base.visible = !onboard && !riders
      base.scale.setScalar(race ? 0.73 : 1)
      assembly.update(p.driving ? s.spin : 0, t, split, p.friendly)
      wheels.forEach((wheel, i) => {
        wheel.position.x = (i < 2 ? -1 : 1) * (1.07 + 0.57 * split)
      })
      shadow.visible = split < 0.5
      camera.clearViewOffset()
      camera.aspect = width / height
      const compact = width < 881
      const offset = compact
        ? 0
        : Math.min(422, Math.max(344, width * 0.29)) + Math.max(24, width * 0.04)
      if (riders) {
        const x = riders.reduce((n, a) => n + a.state.x, 0) / riders.length
        const zoom = Math.max(1, (1.06 * height) / (width - offset))
        const y = elevation(id, x)
        camera.position.set(x - 12 * zoom, y + 16 * zoom, 0)
        camera.lookAt(x, y, 0)
        camera.fov = 55
        camera.setViewOffset(width, height, offset * 0.5, 0, width, height)
      } else if (!road) {
        base.position.set(0, arena ? 0.044 : 0.024, 0)
        base.rotation.set(0, rotate, 0)
        const panel = offset
        const usable = width - panel
        const d = Math.max(compact ? 9.85 : 8.85, (7.9 * height) / usable) * (1 + split * 0.16)
        const a = 0.198 + tilt
        const focus = 1.41 + 0.24 * split
        camera.position.set(0, focus + d * Math.sin(a), d * Math.cos(a))
        camera.lookAt(0, focus, 0)
        camera.fov = 36
        camera.setViewOffset(
          width,
          height,
          panel * 0.5,
          -height * (compact ? 0.054 : 0.042),
          width,
          height,
        )
      } else {
        const x = s.x,
          y = elevation(id, x),
          k = angle(id, x)
        base.position.set(x, y + 0.053, race ? -1.06 : 0)
        base.rotation.set(0, Math.PI / 2, k, 'ZYX')
        const zoom = arena
          ? Math.max(1.22, (0.72 * height) / width)
          : Math.max(1, (1.13 * height) / width)
        if (p.view === 0 && !race) {
          camera.position.set(x - 5.2 * zoom, y + 3.25 * zoom, 5.45 * zoom)
          camera.lookAt(x + 1.5, y + 1.24 + 0.75 * Math.sin(k), 0)
        } else if (!onboard) {
          const otherX = p.arena?.rival?.x ?? x
          const mid = (x + otherX) / 2
          const midY = elevation(id, mid)
          const distance = zoom + Math.abs(x - otherX) * 0.105
          camera.position.set(mid - 7 * distance, midY + 4.55 * distance, 0)
          camera.lookAt(mid + 2, midY + 1.2 + Math.sin(angle(id, mid)), 0)
        } else {
          camera.position.set(x, y + (arena ? 1.48 : 2.15), base.position.z)
          camera.lookAt(x + 8, y + (arena ? -0.24 : 1.25) + Math.sin(k) * 7, base.position.z)
          if (!p.driving) camera.setViewOffset(width, height, offset * 0.5, 0, width, height)
        }
        if (arena && p.driving)
          camera.setViewOffset(
            width,
            height,
            0,
            height * (onboard ? 0.035 : compact ? 0.065 : 0.137),
            width,
            height,
          )
        camera.fov = arena && onboard ? 66 : 49
      }
      world.sun.position.copy(base.position).add(new T.Vector3(-5, 9, 5))
      world.sun.target.position.copy(base.position)
      camera.updateProjectionMatrix()
      renderer.render(scene, camera, p.view === 3)
      if (overlay.current && onboard) sensorOverlay(overlay.current, camera, id, s, p.view)
    }
    frame = requestAnimationFrame(update)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('lostpointercapture', up)
      world.sun.shadow.dispose()
      disposeBatches(scene)
      a.dispose()
      renderer.dispose()
    }
  }, [props.id])
  return (
    <>
      <canvas
        className="vista"
        ref={canvas}
        aria-label="3D 로봇과 야외 코스. 드래그하여 로봇을 회전하세요."
      />
      {props.arena && props.view >= 2 && (
        <canvas ref={overlay} className="perception" aria-hidden="true" />
      )}
    </>
  )
}
