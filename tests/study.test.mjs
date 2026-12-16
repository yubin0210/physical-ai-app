import { test } from 'node:test'
import assert from 'node:assert/strict'
import { worlds, neighbor } from '../src/platform/delivery.ts'
import { validateWorld } from '../src/platform/project.ts'
import { stock } from '../src/drive/physics.ts'
import { presets } from '../src/builder/frame.ts'
import { arena, sameWorld } from '../src/training/arena.ts'
import {
  design,
  experiment,
  assess,
  stats,
  initialOptions,
  studyCsv,
} from '../src/training/study.ts'
import { parseModel } from '../src/training/store.ts'
import { holdout } from '../src/training/validation.ts'
import { evaluate } from '../src/training/learn.ts'
const setup = { robot: { ...stock, name: '로비', suit: 0 }, world: worlds[0] }
const plan = design(setup, worlds, initialOptions)
const result = experiment(plan)
test('generated scenarios are disjoint, reachable and repeatable for a fixed seed', () => {
  assert.deepEqual(design(setup, worlds, initialOptions), plan)
  assert.equal(plan.reference.length, 5)
  for (const density of [14, 26, 38]) {
    const p = design(setup, worlds, { ...initialOptions, density, count: 32, tests: 48 })
    const all = [...p.training, ...p.reference, ...p.fresh]
    assert.equal(all.length, 85)
    all.forEach((w, i) => {
      validateWorld(w)
      assert.equal(
        all.findIndex((v) => sameWorld(v, w)),
        i,
      )
    })
    assert.ok(p.fresh.every((w) => w.blocks.length === density))
  }
})
test('the virtual scanner reads only neighbours in the cardinal frame, including on a rotated chassis', () => {
  const a = arena({ ...setup, robot: { ...setup.robot, frame: { ...presets[2].frame, yaw: 90 } } })
  const s = a.first
  const ranges = a.survey(s).ranges
  for (let d = 0; d < 4; d++) {
    assert.equal(ranges[d] < 2, setup.world.blocks.includes(neighbor(s.cell, d)))
    assert.deepEqual(a.survey({ ...s, dir: d }).ranges, ranges)
  }
})
test('matched conditions reproduce, training maps are excluded, study models reload and replay', () => {
  assert.deepEqual(experiment(plan), result)
  assert.deepEqual(result.models[1].policy, result.models[2].policy)
  const held = holdout(setup.world, [...plan.training, ...worlds], result.models)
  assert.deepEqual(held, plan.reference)
  for (const [i, m] of result.models.entries()) {
    const restored = parseModel(JSON.stringify(m))
    const { world, trials } = result.rows[1]
    const a = arena({ world, robot: setup.robot })
    const t = evaluate(a, restored.policy, restored.config)
    assert.deepEqual(t, trials[i])
    const last = a.replay(t.moves).at(-1)
    assert.equal(last.tick / 10, t.seconds)
    assert.equal(last.delivered, t.success)
    restored.config.navigation.maps.push({ ...setup.world, name: 'duplicate' })
    assert.throws(() => parseModel(JSON.stringify(restored)))
  }
  const unseen = result.rows.slice(1)
  assert.equal(stats(unseen, 0).wins, 0)
  assert.ok(stats(unseen, 1).wins > 0)
  assert.equal(stats(unseen, 2).wins, unseen.length)
  assert.equal(stats(unseen, 3).wins, 16)
  assert.equal(studyCsv(result).split('\r\n').length, 1 + result.rows.length * 4)
})
test('new evaluation seed changes only generated test maps, leaves policies untouched', () => {
  const next = design(setup, worlds, { ...initialOptions, testSeed: 1234 })
  assert.deepEqual(next.training, plan.training)
  assert.notDeepEqual(next.fresh, plan.fresh)
  const models = structuredClone(result.models)
  const nextReport = assess(next, models)
  assert.deepEqual(models, result.models)
  assert.deepEqual(nextReport.rows.slice(0, 6), result.rows.slice(0, 6))
})
