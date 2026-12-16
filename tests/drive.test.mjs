import test from 'node:test'
import assert from 'node:assert/strict'
import {
  simulate,
  optimize,
  tick,
  stock,
  startState,
  tracks,
  elevation,
  angle,
} from '../src/drive/physics.ts'
test('slopes agree with elevation and every optimized build stops within tolerance', () => {
  for (const [id, t] of tracks.entries()) {
    for (let x = 0.23; x < t.goal; x += 0.125) {
      const derivative = (elevation(id, x + 0.0001) - elevation(id, x - 0.0001)) / 0.0002
      assert.ok(Math.abs(derivative - Math.tan(angle(id, x))) < 1e-5)
    }
    const result = optimize(id)
    const drive = simulate(id, result.best)
    assert.equal(drive.outcome, 'success')
    assert.equal(result.time, drive.t)
    assert.ok(drive.t <= t.time && Math.abs(drive.x - t.goal) <= t.margin)
    assert.equal(drive.v, 0)
  }
})
test('stock rover completes meadow, slips on sand, reaches ice finish too fast', () => {
  assert.equal(simulate(0, stock).outcome, 'success')
  const sand = simulate(1, stock)
  assert.ok(sand.slip > 0)
  assert.equal(sand.outcome, 'stalled')
  assert.equal(simulate(1, { ...stock, wheel: 1, motor: 2 }).outcome, 'success')
  assert.notEqual(simulate(2, stock).outcome, 'success')
})
test('changing the range affects when the controller brakes on ice', () => {
  const b = { wheel: 2, motor: 1, power: 100, sensor: 0 }
  const short = simulate(2, b)
  const long = simulate(2, { ...b, sensor: 1 })
  assert.equal(short.outcome, 'overshot')
  assert.equal(long.outcome, 'success')
  assert.ok(long.brakeAt < short.brakeAt)
})
test('manual throttle and braking can finish. After completion the state is frozen', () => {
  const s = startState()
  while (!s.outcome) tick(s, 0, stock, s.x < 31 ? 'gas' : 'brake')
  assert.equal(s.outcome, 'success')
  const completed = structuredClone(s)
  tick(s, 0, stock, 'gas')
  assert.deepEqual(s, completed)
})
