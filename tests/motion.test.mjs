import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, advance, waypoints, csv } from '../src/program/motion.ts'
import { stock } from '../src/drive/physics.ts'
import { worlds } from '../src/platform/delivery.ts'
const w = worlds[0]
test('lidar, hardware and collision stop', () => {
  const s = start(w, stock)
  assert.equal(s.front, 6)
  assert.equal(start(w, { ...stock, sensor: 2 }).front, 6.7)
  const drive = { speed: 8, turn: 0 }
  let p = advance(w, stock, s, drive)
  assert.ok(p.speed > 0 && p.speed < advance(w, { ...stock, motor: 2 }, s, drive).speed)
  for (let i = 0; i < 40; i++) p = advance(w, stock, p, drive)
  assert.equal(p.collisions, 1)
  assert.equal(p.speed, 0)
  assert.ok(p.front < 0.01 && p.front >= 0)
  assert.equal(csv([s, p]).split('\r\n').length, 3)
})
for (const w of worlds)
  test(w.name + ' waypoint tracking', () => {
    let s = start(w, stock),
      path = waypoints(w)
    while (!s.delivered && s.tick < 2400) {
      const [x, z] = path[0],
        d = Math.hypot(x - s.x, z - s.z)
      const error = (((Math.atan2(x - s.x, s.z - z) * 180) / Math.PI - s.angle + 540) % 360) - 180
      if (d < 0.22) path.shift()
      s = advance(
        w,
        stock,
        s,
        d < 0.22
          ? { speed: 0, turn: 0 }
          : { speed: Math.abs(error) < 10 ? Math.min(3, d * 3) : 0, turn: error * 6 },
      )
    }
    assert.equal(s.delivered, true)
    assert.equal(s.collisions, 0)
  })
test('clockwise quarter turn brings the previous right scan into view', () => {
  const w = worlds[1]
  let s = start(w, stock)
  const right = s.right
  assert.ok(right < s.left)
  for (let step = 0; step < 10; step++) s = advance(w, stock, s, { speed: 0, turn: 90 })
  assert.ok(Math.abs(s.front - right) < 1e-6)
  assert.ok(Math.abs(s.angle - 90) < 1e-6)
})
