import test from 'node:test'
import assert from 'node:assert/strict'
import {
  boards,
  experiment,
  baseRewards,
  trainBatch,
  evaluate,
  BATCHES,
  key,
  spawn,
  move,
  rate,
  BOTS,
} from '../src/rl.ts'
function learn(id, coin = 10, sensor = false, move = -1) {
  const e = experiment({ ...baseRewards, coin, move }, sensor)
  for (let i = 0; i < BATCHES; i++) trainBatch(boards[id], e)
  return evaluate(boards[id], e)
}
test('walls block motion and coins pay only on first visit', () => {
  const b = boards[1]
  const s = spawn(b)
  const wall = move(b, s, 3, baseRewards)
  assert.equal(wall.pos, s.pos)
  assert.equal(wall.score, -31)
  let current = s
  for (const d of [0, 0, 1, 1]) current = move(b, current, d, baseRewards)
  assert.equal(current.score, 9)
  assert.equal(move(b, move(b, current, 3, baseRewards), 1, baseRewards).score, -1)
})
test('completed episodes only, terminal states have no future value, evaluation is read-only', () => {
  const b = boards[0],
    e = experiment(),
    other = experiment()
  for (let mask = 0; mask < 2; mask++) other.q[key({ pos: b.goal, mask })] = [500, 500, 500, 500]
  for (let i = 0; i < BATCHES; i++) {
    const paths = trainBatch(b, e)
    trainBatch(b, other)
    assert.equal(paths.length, BOTS)
    assert.equal(e.recent.length, Math.min(50, (i + 1) * BOTS))
    assert.equal(rate(e), e.curve[i])
  }
  for (const s of Object.keys(e.q)) assert.deepEqual(e.q[s], other.q[s])
  const copy = structuredClone(e)
  assert.ok(evaluate(b, e).success)
  assert.deepEqual(e, copy)
})
test('experience survives serialization, sensor prevents collisions', () => {
  const e = experiment(baseRewards, true)
  for (let i = 0; i < 10; i++) {
    const paths = trainBatch(boards[2], e)
    assert.ok(paths.flat().every((p) => !p.wall))
  }
  const reloaded = JSON.parse(JSON.stringify(e))
  trainBatch(boards[2], reloaded)
  trainBatch(boards[2], e)
  assert.deepEqual(e, reloaded)
})
test('reward design changes routes and each mission can be completed', () => {
  for (const sensor of [false, true]) {
    assert.ok(learn(0, 10, sensor).success)
    assert.equal(learn(1, 0, sensor).last.mask, 0)
    assert.ok(learn(1, 50, sensor).success)
    assert.equal(learn(2, 10, sensor).success, false)
    assert.equal(learn(2, 0, sensor).steps, 13)
    assert.ok(learn(2, 0, sensor, -3).success)
  }
})
