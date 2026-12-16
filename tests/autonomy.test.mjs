import test from 'node:test'
import assert from 'node:assert/strict'
import { startState, tick, tracks } from '../src/drive/physics.ts'
import {
  example,
  runPolicy,
  rookie,
  training,
  remaining,
  record,
  capture,
  imitate,
  decide,
  cars,
  observe,
  reward,
  winner,
  fleetSize,
  generations,
} from '../src/drive/autonomy.ts'

function fit(id, start) {
  const t = training(id, start)
  let steps = 0
  assert.equal(t.agents.length, fleetSize)
  const initial = t.agents.map((a) => a.policy)
  assert.equal(new Set(initial.map((p) => p.gap)).size > 5, true)
  while (!t.step()) assert.ok(++steps < generations * 2000)
  const first = initial.map((p) => runPolicy(id, p))
  assert.equal(t.history[0].rate, first.filter((a) => a.outcome === 'success').length / fleetSize)
  assert.ok(
    Math.abs(t.history[0].reward - first.reduce((sum, s) => sum + reward(s, id), 0) / fleetSize) <
      1e-8,
  )
  assert.equal(t.history.length, generations)
  assert.ok(t.step())
  return t
}
test('manual driving determines the output and the first brake threshold', () => {
  const s = startState(),
    log = record()
  assert.equal(observe(s, 0), null)
  assert.equal(decide(s, 0, { gap: 100, throttle: 1 }), 'gas')
  assert.equal(imitate(log), null)
  while (s.x < 26) {
    capture(log, s, 0, 'gas')
    tick(s, 0, cars[0], 'gas')
  }
  for (let i = 0; i < 40; i++) {
    capture(log, s, 0, 'coast')
    tick(s, 0, cars[0], 'coast')
  }
  const gap = observe(s, 0)
  capture(log, s, 0, 'brake')
  tick(s, 0, cars[0], 'brake')
  capture(log, s, 0, 'gas')
  const p = imitate(log)
  assert.equal(p.gap, gap)
  assert.equal(p.throttle, (log.samples - 40) / log.samples)
  assert.equal(runPolicy(0, p).outcome, 'short')
  assert.equal(runPolicy(0, example(0)).outcome, 'success')
})
for (let id = 0; id < 3; id++)
  test('learn, transfer and recover on ' + tracks[id].name, () => {
    const t = fit(id, rookie)
    const before = runPolicy(id, rookie)
    assert.equal(before.outcome, 'short')
    const after = runPolicy(id, t.best)
    assert.equal(after.outcome, 'success')
    assert.ok(Math.abs(remaining(after, id)) < 0.1)
    assert.ok(reward(after, id) > reward(before, id))
    assert.equal(winner(after, before, id), 1)
    assert.equal(winner(before, after, id), -1)
    assert.equal(winner(after, after, id), 0)
    assert.equal(runPolicy((id + 1) % 3, JSON.parse(JSON.stringify(t.best))).outcome, 'success')
    assert.equal(runPolicy(id, fit(id, { throttle: 0.33, gap: 17 }).best).outcome, 'success')
    const p = example(id)
    assert.ok(reward(runPolicy(id, fit(id, p).best), id) >= reward(runPolicy(id, p), id))
  })
