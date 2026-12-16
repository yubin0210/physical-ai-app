import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  parseRig,
  parseNetwork,
  rollout,
  predict,
  simulation,
  traceCsv,
  horizon,
  track,
} from '../src/control/engine.ts'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { presets } from '../src/builder/frame.ts'
import { advance, start } from '../src/program/motion.ts'
const robot = { ...stock, name: 'R01', suit: 0 }
const setup = { world: worlds[0], robot }
const net = parseNetwork(readFileSync('src/control/torch.json', 'utf8'))
test('continuous observations agree with the motion engine and clip commands', () => {
  const sim = simulation(setup)
  const a = sim.step({ speed: 8, turn: 500 })
  assert.deepEqual(
    a.state,
    advance(setup.world, robot, start(setup.world, robot), { speed: 3, turn: 180 }),
  )
  assert.ok(a.obs.vector.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
  assert.equal(a.obs.vector.length, 7)
  assert.throws(() => sim.step({ speed: NaN, turn: 25 }))
  const t = track(setup)
  t.step({ speed: -99, turn: -200 })
  assert.deepEqual(t.trace().commands, [{ speed: -3, turn: -180 }])
})
test('stopped controllers truncate and collisions terminate', () => {
  const sim = simulation(setup)
  for (let i = 0; i < horizon; i++) sim.step({ speed: 0, turn: 0 })
  assert.equal(sim.info().truncated, true)
  assert.equal(sim.info().terminated, false)
  assert.throws(() => sim.step({ speed: 0, turn: 0 }))
  const collision = simulation(setup)
  let end
  do {
    end = collision.step({ speed: 3, turn: 0 })
  } while (!end.terminated && !end.truncated)
  assert.ok(end.state.hit && end.reward < -19)
})
test('PyTorch model, trace timing and aggregate error', () => {
  const run = rollout(setup, net)
  assert.equal(run.commands.length, 209)
  assert.equal(run.frames.length, 210)
  assert.equal(run.sensors.length, 210)
  assert.equal(run.frames.at(-1).delivered, true)
  assert.equal(
    run.total,
    run.rewards.reduce((s, v) => s + v, 0),
  )
  assert.equal(run.rmse.toFixed(3), '0.122')
  assert.equal(traceCsv(run).split('\n').length, 210)
  assert.equal(rollout(setup).frames.at(-1).delivered, true)
})
test('custom frame survives rig exchange and affects trajectory', () => {
  const rig = { format: 'robolab.rig.v1', ...setup, robot: { ...robot, frame: presets[3].frame } }
  const copy = parseRig(JSON.stringify(rig))
  assert.deepEqual(copy.robot, rig.robot)
  const trace = rollout(copy, net)
  assert.notEqual(trace.frames[1].speed, rollout(setup, net).frames[1].speed)
  assert.ok(trace.frames.at(-1).delivered)
  assert.throws(() => parseRig(JSON.stringify({ ...rig, robot: { ...robot, frame: {} } })))
  assert.throws(() => parseRig(JSON.stringify({ ...rig, world: { ...setup.world, blocks: [-1] } })))
})
test('network checks schema, finite parameters and layer shapes', () => {
  for (const change of [
    { format: 'other' },
    { features: [...net.features].reverse() },
    { layers: [] },
    { layers: net.layers.slice(1) },
    { layers: [{ weight: [[]], bias: [null] }] },
  ])
    assert.throws(() => parseNetwork(JSON.stringify({ ...net, ...change })))
  const model = parseNetwork(
    JSON.stringify({
      ...net,
      layers: [{ weight: [Array(7).fill(0), Array(7).fill(0)], bias: [10, -9] }],
    }),
  )
  assert.deepEqual(predict(model, Array(7).fill(1)), { speed: 3, turn: -180 })
})
