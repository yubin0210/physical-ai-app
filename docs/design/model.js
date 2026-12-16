import * as T from 'three'
import { Parts, group, tire, steel, black, snow } from '../../src/drive/models'
import { createRenderer } from '../../src/drive/render'
import { shade } from '../../src/drive/world'

export function studio(el) {
  const renderer = createRenderer(el)
  const a = new Parts(),
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(29, 1, 0.01, 70)
  scene.add(new T.HemisphereLight(0xe9f6ff, 0xbfc8e1, 1.96))
  for (const [x, y, z, c, intensity] of [
    [-3, 7, 5, 0xfff7e6, 2.1],
    [4, 4, -4, 0xddefff, 1.18],
  ]) {
    const key = new T.DirectionalLight(c, intensity)
    key.position.set(x, y, z)
    scene.add(key)
  }
  const root = group(scene),
    body = group(root),
    top = group(body),
    head = group(top)
  const box = (...args) => a.box(...args),
    cyl = (...args) => a.cyl(...args)
  const pearl = 0xf3f2ee,
    cobalt = 0x3857eb,
    carbon = 0x222c38,
    edge = 0x93a1b4,
    amber = 0xff9125,
    glass = 0x0e1724,
    light = 0x53ffe9
  const shadeMain = shade(a, root, 0, 0.01, 0, 1.74, 1.51, 0.34)
  shadeMain.rotation.y = 1.57
  shadeMain.visible = renderer.gpu
  const tires = []
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      const wheel = tire(a, root, 0)
      wheel.position.set(s * 1.07, 0.46, f * 0.85)
      const shadow = shade(a, root, s * 1.07, 0.026, f * 0.85, 0.39, 0.39, 0.82)
      shadow.visible = renderer.gpu
      tires.push({ wheel, shadow, s })
      box(root, steel, s * 0.82, 0.46, 0.85 * f, 0.5, 0.23, 0.32, 0.035)
      box(body, pearl, s * 0.987, 0.973, 0.85 * f, 0.68, 0.152, 0.96, 0.063)
      box(body, cobalt, s * 1.329, 0.969, 0.85 * f, 0.018, 0.076, 0.64, 0.009)
      for (let j = 0; j < 3; j++)
        box(body, carbon, s * 1.34, 0.97, 0.85 * f - 0.196 + j * 0.056, 0.009, 0.085, 0.021)
    }
  }
  box(root, carbon, 0, 0.4, 0, 1.8, 0.32, 2.36, 0.115)
  box(root, edge, 0, 0.54, 0, 1.71, 0.163, 2.49, 0.063)
  box(body, black, 0, 0.671, 0, 1.84, 0.22, 2.64, 0.08)
  box(body, pearl, 0, 0.833, 0, 1.76, 0.264, 2.57, 0.1)
  box(body, carbon, 0, 0.94, 0, 1.66, 0.15, 2.44, 0.071)
  box(body, pearl, 0, 1.011, 0, 1.64, 0.08, 2.42, 0.039)
  box(body, steel, 0, 1.078, -0.636, 1.41, 0.066, 0.85, 0.028)
  for (let j = -3; j <= 3; j++) box(body, black, j * 0.175, 1.107, -0.648, 0.062, 0.02, 0.75, 0.009)
  box(body, carbon, 0, 0.54, 1.237, 1.04, 0.216, 0.255, 0.055)
  box(body, cobalt, 0, 0.56, 1.368, 0.64, 0.12, 0.02, 0.009)
  for (const s of [-1, 1]) {
    box(body, black, s * 0.569, 0.841, 1.292, 0.437, 0.122, 0.062, 0.022)
    box(body, 0x9cfcff, s * 0.569, 0.844, 1.327, 0.345, 0.064, 0.02, 0.008, false)
    for (let j = 0; j < 5; j++)
      box(body, carbon, s * 0.886, 0.84, (j - 2) * 0.064, 0.01, 0.122, 0.029).rotation.x = 0.32
    for (const f of [-1, 1]) cyl(body, black, s * 0.695, 1.057, f * 1.041, 0.04, 0.028, 6)
  }
  // Tool mount, swivel and stereo module.
  cyl(top, black, 0, 1.105, 0.42, 0.454, 0.133, 48)
  cyl(top, cobalt, 0, 1.18, 0.42, 0.42, 0.064, 48)
  cyl(top, steel, 0, 1.242, 0.42, 0.317, 0.104, 48)
  head.position.set(0, 1.57, 0.44)
  box(head, pearl, 0, 0, 0, 1.56, 0.69, 0.78, 0.143)
  box(head, edge, 0, 0, 0.326, 1.464, 0.585, 0.198, 0.093)
  box(head, glass, 0, 0, 0.37, 1.444, 0.56, 0.173, 0.086)
  const optics = group(head),
    face = group(head)
  for (const s of [-1, 1]) {
    for (const [r, z, c] of [
      [0.151, 0.464, steel],
      [0.126, 0.475, black],
      [0.087, 0.486, 0x165579],
      [0.066, 0.497, glass],
    ]) {
      cyl(optics, c, s * 0.458, 0, z, r, 0.023, 32).rotation.x = Math.PI / 2
    }
    a.sphere(optics, 0x86c1ff, s * 0.458 - 0.018, 0.025, 0.505, 0.024, 10)
    box(face, light, s * 0.314, 0.015, 0.463, 0.082, 0.236, 0.021, 0.01, false)
    for (const [r, c, x] of [
      [0.188, black, 0.781],
      [0.133, cobalt, 0.809],
      [0.077, edge, 0.831],
    ])
      cyl(head, c, s * x, 0, -0.02, r, 0.045, 16).rotation.z = Math.PI / 2
  }
  box(optics, light, 0, 0, 0.461, 0.243, 0.034, 0.01, 0.004, false)
  for (let i = -4; i <= 4; i++)
    box(face, light, i * 0.023, -0.11 + 0.0027 * i * i, 0.462, 0.029, 0.025, 0.01, 0, false)
  const beacon = group(body, 0, 1.125, -0.735)
  for (const [r, h, y, c] of [
    [0.287, 0.078, 0, black],
    [0.246, 0.167, 0.118, carbon],
    [0.255, 0.039, 0.15, amber],
    [0.232, 0.047, 0.228, snow],
  ])
    cyl(beacon, c, 0, y, 0, r, h, 40)
  for (const s of [-1, 1]) {
    cyl(body, black, s * 0.66, 1.16, -0.915, 0.061, 0.17, 16)
    cyl(body, steel, s * 0.66, 1.362, -0.915, 0.023, 0.368, 12)
    cyl(body, amber, s * 0.66, 1.553, -0.915, 0.032, 0.068, 12)
  }
  let yaw = 0.67,
    pitch = 0.357,
    drag = null,
    sep = false
  function draw() {
    const w = el.clientWidth,
      h = el.clientHeight
    if (!w || !h) return
    const d = Math.max(8.55, (10.5 * h) / w) * (sep ? 1.16 : 1)
    root.rotation.y = yaw
    cam.position.set(0, 1.06 + d * Math.sin(pitch), d * Math.cos(pitch))
    cam.lookAt(0, sep ? 1.2 : 0.735, 0)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
  }
  function resize() {
    const ratio = Math.min(1.75, devicePixelRatio)
    renderer.size(
      Math.max(1, Math.round(el.clientWidth * ratio)),
      Math.max(1, Math.round(el.clientHeight * ratio)),
    )
    draw()
  }
  new ResizeObserver(resize).observe(el)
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
    update(friendly, split, sensor) {
      sep = split
      face.visible = friendly
      optics.visible = !friendly
      body.position.y = split ? 0.41 : 0
      top.position.y = split ? 0.46 : 0
      for (const { wheel, shadow, s } of tires)
        shadow.position.x = wheel.position.x = s * (split ? 1.64 : 1.07)
      beacon.scale.y = 1 + sensor * 0.7
      draw()
    },
    reset() {
      yaw = 0.67
      pitch = 0.357
      draw()
    },
  }
}
