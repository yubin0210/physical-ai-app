import * as T from 'three'
import { Parts, group, black, orange, cyan, snow, steel } from './models'
import { tracks, elevation, angle } from './physics'
const grounds = [
  [0x89d758, 0x56bc55, 0x34a567, 0x67b5ad, 0x468fa3, 0xb4eaff, 0x64c1fa],
  [0xffbe66, 0xeaa351, 0xda6b44, 0xd27253, 0xb05043, 0xffe1bc, 0x62b9ee],
  [0xebfaff, 0xbce8f9, 0x73bbef, 0x6d9bce, 0x4669ac, 0xd2eaff, 0x6c9de9],
]
export function shade(
  a: Parts,
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  alpha = 0.34,
) {
  const g = group(p, x, y, z)
  for (let i = 0; i < 4; i++) {
    const c = a.cyl(g, 0x163352, 0, i * 0.001, 0, 1, 0.002, 24)
    c.scale.x = w * (1 - i * 0.16)
    c.scale.z = d * (1 - i * 0.16)
    const id = 0x5000000 + Math.round(alpha * 100)
    if (!a.mats.has(id))
      a.mats.set(
        id,
        new T.MeshBasicMaterial({
          color: 0x12243e,
          transparent: true,
          opacity: alpha * 0.34,
          depthWrite: false,
        }),
      )
    c.material = a.mats.get(id)!
    c.castShadow = false
  }
  return g
}
export function scenery(a: Parts, s: T.Scene, id: number) {
  const [grass, light, tree, mountain, deep, haze, sky] = grounds[id]
  s.fog = new T.FogExp2(haze, 0.028)
  s.add(new T.HemisphereLight(0xe5f7ff, 0xc3c8eb, 1.88))
  const sun = new T.DirectionalLight(0xfff3dc, 2.18)
  sun.position.set(-5, 9, 5)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(1024)
  Object.assign(sun.shadow.camera, { left: -5, right: 5, bottom: -5, top: 5, near: 1, far: 24 })
  sun.shadow.bias = -0.00045
  sun.shadow.normalBias = 0.014
  s.add(sun, sun.target)
  const rim = new T.DirectionalLight(0xc8eeff, 1.1)
  rim.position.set(3, 4, -4)
  s.add(rim)
  let seed = 933
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
  const env = group(s),
    meadow = group(env)
  const plants = group(env)
  const turbines: T.Group[] = []
  const pine = (parent: T.Group, x: number, y: number, z: number, h: number) => {
    const g = group(parent, x, y, z)
    if (id === 1) {
      a.cyl(g, 0x349571, 0, 0.42, 0, 0.09, 0.87, 7)
      for (const i of [-1, 1]) {
        a.cyl(g, 0x55a961, i * 0.19, 0.55 + i * 0.086, 0, 0.058, 0.29, 7)
        a.box(g, 0x55a961, i * 0.1, 0.434 + i * 0.086, 0, 0.25, 0.091, 0.1)
      }
    } else {
      a.cyl(g, 0x93654e, 0, 0.22, 0, 0.065, 0.46, 6)
      for (let i = 0; i < 3; i++)
        a.cyl(
          g,
          id === 2 ? [0x39839f, 0x9adbff, 0xf2fcff][i] : [0x14765c, 0x15965b, 0x3db757][i],
          0,
          0.406 + i * 0.2,
          0,
          0.322 - i * 0.055,
          0.49,
          7,
          0,
        )
    }
    g.scale.setScalar(h)
  }
  function windmill(parent: T.Group, x: number, y: number, z: number, k: number) {
    const base = group(parent, x, y, z)
    a.cyl(base, snow, 0, 1.5, 0, 0.105, 3, 12, 0.48)
    a.cyl(base, steel, 0, 0.24, 0, 0.112, 0.48, 12, 0.91)
    a.box(base, snow, 0, 3, 0, 0.25, 0.27, 0.54, 0.06)
    const shaft = group(base, 0, 3, 0.3)
    a.sphere(shaft, snow, 0, 0, 0.08, 0.16, 10)
    a.sphere(shaft, orange, 0, 0, 0.16, 0.105, 10)
    for (let j = 0; j < 3; j++) {
      const blade = group(shaft)
      blade.rotation.z = (2 * Math.PI * j) / 3
      a.cyl(blade, snow, 0, 0.89, 0, 0.119, 1.6, 4, 0.21)
      a.cyl(blade, 0xff6748, 0, 1.5, 0, 0.045, 0.122, 4, 0.83)
    }
    shaft.rotation.z = rand() * 6.28
    base.scale.setScalar(k)
    turbines.push(shaft)
  }
  // The valley drops below the launch platform to open the distant skyline.
  for (let i = 0; i < 40; i++) {
    const x = i * 3.4 - 42,
      z = -34 - rand() * 17
    a.rock(env, rand() > 0.5 ? mountain : deep, x, -11, z, 6 + rand() * 8, 9 + rand() * 7, 7)
    if (i % 3 === 0) {
      const m = group(env, x, 3.5 + rand() * 3, z + 6)
      for (let k = -2; k <= 2; k++)
        a.rock(m, snow, k * 1.74, -Math.abs(k) * 0.42, 0, 2.45, 1.1 + rand() * 0.95, 2.06, 1)
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = i * 4 - 23,
      z = -20 - rand() * 6
    a.rock(env, rand() > 0.5 ? tree : light, x, -7.5, z, 7 + rand() * 4, 6 + rand() * 3, 6, 1)
  }
  for (let i = 0; i < 12; i++)
    a.rock(env, grass, i * 7 - 14, -6.7, -12, 8, 5.5 + rand() * 0.85, 6.8, 1)
  for (const z of [-6, 0, 6]) a.box(meadow, grass, 0, -1.03, z, 34, 0.5, 6)
  for (const [x, z, h] of [
    [-12, -6, 1.95],
    [4.3, -8, 1.67],
    [8, -8, 1.13],
    [-11, -7, 1.45],
  ]) {
    if (id === 1) {
      a.cyl(plants, 0xb24e38, x, 0.89, z, 1.58, h * 2, 7, 0.79)
      a.cyl(plants, 0xe07141, x, 0.89 + h, z, 1.34, h * 0.58, 7, 0.88)
      a.cyl(plants, 0xffbb69, x, 0.9 + h * 1.3, z, 1.3, 0.32, 7, 0.87)
    } else windmill(plants, x, -0.7, z, h * 0.76)
  }
  for (let i = 0; i < (id === 1 ? 23 : 56); i++) {
    const x = rand() * 24 - 12,
      z = -3.4 - rand() * 6
    if (Math.abs(x) > 2) pine(plants, x, -0.91, z, 0.8 + rand() * 2.6)
  }
  for (let i = 0; i < 110; i++) {
    const x = rand() * 20 - 10,
      z = rand() * 8 - 6
    if (x * x + z * z < 10) continue
    const r = 0.25 + rand() * 0.58
    a.rock(plants, id === 1 ? mountain : rand() > 0.4 ? light : tree, x, -0.8, z, r, r * 0.94, r)
    if (i % 2)
      for (let j = 0; j < 3; j++)
        a.rock(
          plants,
          i % 3 ? 0xffe34a : snow,
          x + j * 0.12,
          -0.2 + r * 0.32,
          z,
          0.07,
          0.099,
          0.062,
        )
  }
  const pad = group(s)
  a.cyl(pad, steel, 0, -0.54, 0, 3.26, 0.71, 64)
  a.cyl(pad, black, 0, -0.29, 0, 3.42, 0.34, 64)
  a.cyl(pad, 0xc5d4e3, 0, -0.117, 0, 3.54, 0.22, 64, 0.986)
  a.cyl(pad, 0xf3faff, 0, -0.025, 0, 3.28, 0.05, 64)
  a.cyl(pad, 0x8294ad, 0, -0.015, 0, 3.15, 0.041, 64)
  a.cyl(pad, 0xc9dae8, 0, 0.002, 0, 3.09, 0.015, 64)
  a.cyl(pad, 0x98afc6, 0, 0.01, 0, 2.61, 0.005, 64)
  a.cyl(pad, 0xe2ecf4, 0, 0.012, 0, 2.59, 0.005, 64)
  for (let i = 0; i < 32; i++) {
    const g = group(pad)
    g.rotation.y = (i * Math.PI) / 16
    a.box(g, 0x899eb3, 0, 0.011, 2.84, 0.021, 0.003, 0.47)
    if (i % 4 === 0) {
      a.box(g, black, 0, -0.15, 3.483, 0.71, 0.139, 0.104, 0.042)
      a.box(g, cyan, 0, -0.146, 3.54, 0.52, 0.054, 0.015, 0.006, false)
      for (const j of [-1, 0, 1])
        a.box(g, orange, j * 0.145, 0.014, 2.84, 0.09, 0.005, 0.238).rotation.y = -0.37
    } else a.cyl(g, steel, 0.16, 0.013, 3.031, 0.031, 0.004, 8)
  }
  // The drive lane follows the same analytical profile used by the simulation.
  const route = group(s)
  const track = tracks[id]
  for (let j = -9; j < track.goal + 17; j++) {
    const x = j + 0.5,
      y = elevation(id, x)
    const g = group(route, x, y, 0)
    g.rotation.z = angle(id, x)
    const length = 1.014 / Math.cos(g.rotation.z)
    a.box(
      g,
      Math.abs(x - track.goal) < 1
        ? 0x29dbc1
        : id === 0
          ? 0x92d561
          : id === 1
            ? 0xffc15c
            : 0xa0dbff,
      0,
      -0.115,
      0,
      length,
      0.23,
      4.9,
    )
    for (const z of [-9, -3, 3, 9]) a.box(g, grass, 0, -1.86, z, length + 0.19, 3.31, 6.04)
    if (j % 6 === 0) {
      const side = j % 12 ? -1 : 1
      if (id === 0) windmill(route, x, y - 0.42, side * 8, 1.26)
      else a.rock(route, id === 1 ? mountain : light, x, y - 1, side * 9, 3, 2 + rand() * 5, 3)
    }
    for (const z of [-1, 1]) {
      a.box(g, j % 2 ? snow : orange, 0, 0.009, z * 2.3, length, 0.12, 0.22)
      if (!(j % 4)) {
        a.cyl(g, black, 0, 0.421, z * 2.64, 0.065, 0.9, 8)
        a.cyl(g, orange, 0, 0.81, z * 2.64, 0.083, 0.183, 8)
        pine(g, 0, -0.47, z * (4 + rand() * 3), 1.3 + rand() * 2)
      }
    }
    if (j % 2 === 0) a.box(g, snow, 0, 0.007, 0, 0.42, 0.009, 0.07)
  }
  const finish = group(route, track.goal, elevation(id, track.goal), 0)
  for (const i of [-1, 1]) {
    a.box(finish, black, 0, 2.05, i * 2.18, 0.27, 4.1, 0.27)
    a.box(finish, cyan, -0.139, 2.12, i * 2.18, 0.032, 3.32, 0.106, 0, false)
  }
  for (let j = 0; j < 14; j++)
    for (let k = 0; k < 2; k++) {
      a.box(finish, (j + k) % 2 ? snow : black, 0, 4 + k * 0.33, (j - 6.5) * 0.33, 0.26, 0.33, 0.33)
      a.box(
        finish,
        (j + k) % 2 ? snow : black,
        k * 0.24,
        0.018,
        (j - 6.5) * 0.33,
        0.24,
        0.012,
        0.33,
      )
    }
  for (const o of [env, route, pad]) o.traverse((m) => (m.castShadow = false))
  return { sky, haze, route, pad, plants, meadow, turbines, sun }
}
