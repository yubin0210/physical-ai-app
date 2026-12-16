import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stock } from '../src/drive/physics.ts'
import { worlds } from '../src/platform/delivery.ts'
import {
  axles,
  normalize,
  presets,
  standard,
  valid,
  parseFrame,
  metrics,
} from '../src/builder/frame.ts'
import { start, advance, overlaps, radians, csv } from '../src/program/motion.ts'

test('fit wheel pairs, clear tyre overlap and constrain the mount to the deck', () => {
  for (const { frame } of presets) {
    assert.ok(valid(frame))
    assert.equal(axles(frame).length * 2, frame.count)
    assert.ok(
      axles(frame)
        .slice(1)
        .every((z, i) => z - axles(frame)[i] >= 57.99),
    )
  }
  const extreme = normalize({
    ...standard,
    width: 116,
    length: 95,
    count: 8,
    right: -900,
    forward: 220,
    yaw: 316,
  })
  assert.deepEqual(
    [extreme.length, extreme.base, extreme.track, extreme.right, extreme.forward, extreme.yaw],
    [190, 174, 152, -43, 79, 180],
  )
  for (const frame of [
    null,
    [],
    { ...standard, right: 70 },
    { ...standard, base: 0 },
    { ...standard, count: 5 },
    { ...standard, count: 6 },
    { ...standard, yaw: '0' },
  ]) {
    assert.throws(() => parseFrame(JSON.stringify({ format: 'robolab.frame.v1', frame })))
  }
})
test('laser origin translates with the sensor, not the bumper', () => {
  const observed = (patch) =>
    start(worlds[0], { ...stock, sensor: 2, frame: { ...standard, ...patch } })
  assert.equal(observed({ forward: 0 }).front, 7.5)
  assert.ok(Math.abs(observed({ forward: 40 }).front - 7.1) < 1e-10)
  assert.ok(Math.abs(observed({ right: 15, yaw: 90 }).front - 4.35) < 1e-10)
  assert.equal(observed({ yaw: -90 }).front, observed({}).left)
  assert.equal(observed({}).body.sensor_forward, 0.15)
})
test('oriented footprint contacts a corner when turning and respects frame width', () => {
  const pose = { x: 1, z: 1, angle: 0 }
  const w = { ...worlds[0], blocks: [] }
  assert.equal(overlaps(w, pose, 1.6, 1.7), false)
  assert.equal(overlaps(w, { ...pose, angle: 45 }, 1.6, 1.7), true)
  assert.equal(overlaps({ ...w, blocks: [1] }, { x: 2.2, z: 1.5, angle: 0 }, 1, 1), false)
  assert.equal(overlaps({ ...w, blocks: [1] }, { x: 2.2, z: 1.5, angle: 0 }, 1.8, 1), true)
})
test('wheel feedback satisfies differential-drive heading on every chassis', () => {
  const w = worlds[0]
  for (const { frame } of presets) {
    const robot = { ...stock, frame }
    let s = start(w, robot)
    const turn = 60
    for (let i = 0; i < 10; i++) s = advance(w, robot, s, { speed: 0.5, turn })
    assert.ok(Math.abs((s.leftTravel - s.rightTravel) / s.body.track - radians(s.angle)) < 1e-8)
    assert.ok(Math.abs(s.angle - 60) < 1e-8)
    assert.ok(!s.hit)
  }
})
test('more mass slows acceleration and longer overhang stops earlier', () => {
  const w = worlds[0]
  const drive = (frame) => {
    const b = { ...stock, frame }
    let s = start(w, b)
    for (let i = 0; i < 60; i++) s = advance(w, b, s, { speed: 4, turn: 0 })
    assert.equal(s.collisions, 1)
    assert.equal(s.speed, 0)
    return s.z
  }
  const mini = presets[0].frame,
    large = presets[3].frame
  assert.ok(
    metrics({ ...stock, frame: mini }).acceleration >
      metrics({ ...stock, frame: large }).acceleration,
  )
  assert.ok(drive(large) > drive(mini) + 0.4)
})
test('CSV preserves the applied sensor pose and independent wheel travel', () => {
  const b = { ...stock, frame: { ...standard, yaw: 30, right: 12 } }
  const s = start(worlds[0], b)
  const [header, , next] = csv([s, advance(worlds[0], b, s, { speed: 0, turn: 90 })]).split('\r\n')
  const cols = header.split(','),
    values = next.split(',').map(Number)
  assert.equal(cols.length, values.length)
  const field = (key) => values[cols.indexOf(key)]
  assert.equal(field('sensor_yaw_deg'), 30)
  assert.equal(field('sensor_right_m'), 0.12)
  assert.equal(field('track_m'), 1.06)
  assert.ok(field('left_travel_m') > 0)
  assert.equal(field('left_travel_m'), -field('right_travel_m'))
})
