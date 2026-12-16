import * as T from 'three'
import { Parts, group, rover, disposeBatches, batchStatic } from '../drive/models'
import { createRenderer } from '../drive/render'
import { shade } from '../drive/world'

import type { Machine } from '../builder/frame'
export function studio(el: HTMLCanvasElement) {
  const renderer = createRenderer(el)
  const a = new Parts(),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(29, 1, 0.01, 70)
  scene.add(new T.HemisphereLight(0xe9f6ff, 0xbfc8e1, 1.38))
  for (const [x, y, z, c, intensity] of [
    [-3, 7, 5, 0xfff7e6, 2.45],
    [4, 4, -4, 0xddefff, 1.93],
  ]) {
    const key = new T.DirectionalLight(c, intensity)
    key.position.set(x, y, z)
    if (renderer.gpu && x < 0) {
      key.castShadow = true
      key.shadow.mapSize.set(1024, 1024)
      Object.assign(key.shadow.camera, {
        left: -3.1,
        right: 3.1,
        top: 3.1,
        bottom: -3.1,
        near: 4,
        far: 15,
      })
      key.shadow.camera.updateProjectionMatrix()
      key.shadow.normalBias = 0.008
      key.shadow.bias = -0.0003
    }
    scene.add(key)
  }

  const root = group(scene),
    car = group(root)
  const contact = group(root)
  if (renderer.gpu) {
    const shadow = shade(a, contact, 0, 0.01, 0, 1.74, 1.51, 0.34)
    shadow.rotation.y = Math.PI / 2
  }
  const shadows = [-1, 1].flatMap((s) =>
    [-1, 1].map((f) => {
      const mesh = shade(a, contact, s * 1.07, 0.026, 0.85 * f, 0.39, 0.39, 0.82)
      mesh.visible = renderer.gpu
      return { mesh, s }
    }),
  )
  let model: ReturnType<typeof rover>
  let key = ''
  let zoom = 1
  let yaw = -0.83,
    pitch = 0.283,
    drag: PointerEvent | null = null,
    sep = false
  function draw() {
    const w = el.clientWidth,
      h = el.clientHeight
    if (!w || !h) return
    const d =
      zoom *
      Math.max(7.78, (9.6 * h) / w) *
      (sep ? 1.24 : 1) *
      (1 + Math.max(0, pitch - 0.36) * 0.37)
    root.rotation.y = yaw
    cam.position.set(0, 1.06 + d * Math.sin(pitch), d * Math.cos(pitch))
    cam.lookAt(0, sep ? 1.01 : 0.68, 0)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
  }
  function resize() {
    const ratio = Math.min(
      1.75,
      Math.max(devicePixelRatio, renderer.gpu ? 1.4 : 1.15),
      Math.sqrt((renderer.gpu ? 2100000 : 1150000) / Math.max(1, el.clientHeight * el.clientWidth)),
    )
    renderer.size(
      Math.max(1, Math.round(el.clientWidth * ratio)),
      Math.max(1, Math.round(el.clientHeight * ratio)),
    )
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(el)
  resize()
  el.onpointerdown = (e) => {
    drag = e
    el.setPointerCapture(e.pointerId)
  }
  el.onlostpointercapture = () => (drag = null)
  el.onpointermove = (e) => {
    if (!drag) return
    yaw += (e.clientX - drag.clientX) * 0.013
    pitch = Math.max(0.03, Math.min(1, pitch + (e.clientY - drag.clientY) * 0.007))
    drag = e
    draw()
  }
  el.onkeydown = (e) => {
    if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
      e.preventDefault()
      yaw += e.key === 'ArrowRight' ? 0.23 : -0.23
      draw()
    }
  }
  return {
    dispose() {
      observer.disconnect()
      el.onpointerdown = el.onpointermove = el.onlostpointercapture = el.onkeydown = null
      for (const child of scene.children)
        if (child instanceof T.DirectionalLight) child.shadow.dispose()
      disposeBatches(scene)
      a.dispose()
      renderer.dispose()
    },
    update(friendly: boolean, split: boolean, build: Machine, suit: number) {
      const next = [
        build.sensor,
        build.motor,
        build.wheel,
        suit,
        JSON.stringify(build.frame),
      ].join()
      if (next !== key) {
        disposeBatches(car)
        car.clear()
        const f = build.frame
        zoom = f ? Math.max(0.83, Math.hypot(f.track + 28, f.length) / 189) : 1
        contact.scale.set(f ? f.track / 106 : 1, 1, f ? f.length / 132 : 1)
        model = rover(a, car, build, suit, f)
        if (renderer.gpu) for (const w of model.tires) batchStatic(w)
        key = next
      }
      sep = split
      model.update(0, 0, Number(split), friendly)
      for (const { mesh, s } of shadows) {
        mesh.visible = renderer.gpu && !build.frame
        mesh.position.x = s * (split ? 1.64 : 1.07)
      }
      draw()
    },
    reset() {
      yaw = -0.83
      pitch = 0.283
      draw()
    },
  }
}
