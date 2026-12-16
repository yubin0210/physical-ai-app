import { test } from 'node:test'
import assert from 'node:assert/strict'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { presets } from '../src/builder/frame.ts'
import { arena, teacher, sameWorld } from '../src/training/arena.ts'
import {
  defaults,
  episode,
  reward,
  evaluate,
  updateQ,
  makeNet,
  imitate,
  demonstration,
  point,
} from '../src/training/learn.ts'
import { parseModel } from '../src/training/store.ts'
const robot = { ...stock, name: '로비', suit: 0 }
const setup = { robot, world: worlds[0] }
function fit(setup, config) {
  const a = arena(setup),
    policy = { q: {} },
    history = []
  for (let start = 0; start < config.epochs; start += 8) {
    const rows = Array.from({ length: 8 }, (_, i) => episode(a, policy, config, start + i))
    const scores = rows.map((row) => {
      const steps = a.follow(row.moves).steps,
        values = steps.map(reward)
      updateQ(policy, config, steps, values)
      return values.reduce((s, v) => s + v, 0)
    })
    if (start + 8 === config.epochs) history.push(point(start + 8, rows, scores))
  }
  return { format: 'robolab.policy.v1', name: '기본', policy, setup, config, history, demo: [] }
}
test('V9 hardware affects duration and lidar, all four presets replay a full delivery', () => {
  const times = []
  for (const { frame } of presets) {
    const s = { ...setup, robot: { ...robot, frame } }
    const a = arena(s),
      moves = teacher(s.world)
    const log = demonstration(a, moves)
    const end = a.replay(moves).at(-1)
    assert.equal(end.delivered, true)
    assert.equal(end.tick / 10, log.trial.seconds)
    assert.equal(end.body.wheels, frame.count)
    assert.equal(log.steps.filter((e) => e.pickup).length, 1)
    times.push(end.tick)
  }
  assert.ok(times[3] > times[0])
  const side = arena({ ...setup, robot: { ...robot, frame: { ...presets[0].frame, yaw: 90 } } })
  assert.notEqual(side.first.front, arena(setup).first.front)
})
test('a collision ends the episode and is not a valid demonstration', () => {
  const a = arena(setup)
  const { trial, steps } = a.follow([0, 0, 0, 1])
  assert.equal(trial.moves.length, 3)
  assert.equal(trial.collision, true)
  assert.ok(reward(steps.at(-1)) < -20)
  assert.throws(() => demonstration(a, trial.moves))
})
test('Q training is repeatable and improves the frozen policy without future-map leakage', () => {
  const a = arena(setup),
    m = fit(setup, defaults)
  assert.equal(evaluate(a, { q: {} }, defaults).success, false)
  assert.equal(evaluate(a, m.policy, defaults).success, true)
  assert.deepEqual(fit(setup, defaults).policy, m.policy)
  const copy = JSON.stringify(m)
  const fresh = arena({ ...setup, world: worlds[1] })
  evaluate(fresh, m.policy, m.config)
  assert.equal(JSON.stringify(m), copy)
  assert.equal(
    sameWorld(
      { ...setup.world, name: '사본', blocks: setup.world.blocks.slice().reverse() },
      setup.world,
    ),
    true,
  )
  assert.equal(sameWorld(worlds[1], setup.world), false)
  assert.deepEqual(parseModel(copy), m)
  m.policy.q.bad = [0, 1]
  assert.throws(() => parseModel(JSON.stringify(m)))
})
test('behaviour cloning learns the actual moves and validates network shape on load', () => {
  for (const world of worlds) {
    const scene = { world, robot },
      a = arena(scene),
      config = { ...defaults, method: 'clone', epochs: 128 }
    const demo = teacher(world),
      steps = demonstration(a, demo).steps
    const policy = { net: makeNet(config, a.first), q: {} }
    for (let i = 0; i < 128; i++) imitate(policy.net, config, steps, i)
    const trial = evaluate(a, policy, config)
    assert.deepEqual(trial.moves, demo)
    const model = {
      format: 'robolab.policy.v1',
      name: '시범',
      policy,
      setup: scene,
      config,
      history: [point(128, [trial], [20])],
      demo,
    }
    parseModel(JSON.stringify(model))
    policy.net.output.pop()
    assert.throws(() => parseModel(JSON.stringify(model)))
  }
})
test('a non-default seed, lidar and relative action space yield valid moves', () => {
  const c = {
    ...defaults,
    seed: 591,
    epochs: 128,
    relative: true,
    inputs: { position: false, lidar: true, goal: true, heading: true },
  }
  const m = fit(setup, c)
  assert.ok(Object.keys(m.policy.q).length > 1)
  assert.ok(evaluate(arena(setup), m.policy, c).moves.every((d) => d >= 0 && d < 4))
})
import { holdout, validate, validationCsv } from '../src/training/validation.ts'
test('shared validation rejects copies of every training map, preserves frozen models', () => {
  const m = fit(setup, defaults)
  const models = [m, { ...m, name: '=copied', setup: { ...setup, world: worlds[1] } }]
  const before = JSON.stringify(models)
  const maps = holdout(worlds[0], [...worlds, { ...worlds[0], name: 'renamed' }, worlds[2]], models)
  assert.equal(maps.length, 4)
  assert.ok(maps.every((w) => models.every((m) => !sameWorld(w, m.setup.world))))
  const rows = maps.map((w) => validate(w, robot, models))
  assert.equal(rows[0].tests.length, 2)
  assert.equal(JSON.stringify(models), before)
  assert.equal(validationCsv(rows, models).split('\r\n').length, 9)
  assert.ok(validationCsv(rows, models).includes("'=copied"))
})
