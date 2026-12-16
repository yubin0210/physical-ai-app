import { test } from 'node:test'
import assert from 'node:assert/strict'
import { worlds } from '../src/platform/delivery.ts'
import { stock } from '../src/drive/physics.ts'
import { design, initialOptions } from '../src/training/study.ts'
import { initialLesson, online, onlineCsv, split, wins } from '../src/training/online.ts'
import { arena, teacher, sameWorld } from '../src/training/arena.ts'
import { learnStep, probabilities, evaluate } from '../src/training/learn.ts'
import { parseModel } from '../src/training/store.ts'
import { holdout } from '../src/training/validation.ts'
const setup = { world: worlds[0], robot: { ...stock, suit: 0, name: '로비' } }
const plan = design(setup, worlds, initialOptions)
const run = online(plan, initialLesson)
const [original, student, rehearsal] = run.models
test('updates are causal and prediction at the next cell uses the new weights', () => {
  const { practice } = split(plan, initialLesson)
  const a = arena({ ...setup, world: practice[0] })
  const log = run.logs[0].steps[0]
  const m = structuredClone(original)
  let obs = a.first
  for (const step of log) {
    const state = a.survey(obs)
    const local = probabilities(m.policy.net, m.config, state)
    assert.equal(local[step.action], step.before)
    const event = { ...a.step(obs, step.action), state }
    for (let i = 0; i < 2; i++) learnStep(m.policy.net, m.config, event, initialLesson.lr)
    assert.equal(probabilities(m.policy.net, m.config, state)[step.action], step.after)
    obs = event.next
  }
  assert.ok(log.some((d) => d.prediction !== d.revised))
  assert.deepEqual(
    log.map((d) => d.action),
    teacher(practice[0]),
  )
})
test('same starting network, equal updates, distinct outcomes and a frozen baseline', () => {
  assert.equal(run.updates, 1760)
  assert.equal(
    run.updates,
    run.logs.reduce((s, l) => s + 2 * l.steps[0].length, 0),
  )
  assert.equal(student.config.navigation.online.updates, rehearsal.config.navigation.online.updates)
  assert.notDeepEqual(student.policy, original.policy)
  assert.notDeepEqual(student.policy, rehearsal.policy)
  assert.equal(run.curve.length, initialLesson.rounds + 1)
  assert.deepEqual(run.curve[0].old, [14, 14, 14])
  for (const point of run.curve) assert.equal(point.old[0], 14)
  for (const g of ['new', 'old'])
    assert.deepEqual(
      run.curve.at(-1)[g],
      run.models.map((_, i) => wins(run.rows, g, i)),
    )
  assert.equal(onlineCsv(run).split('\r\n').length, 1 + run.rows.length * 3)
})
test('held-out layouts are disjoint and changing the test seed cannot train the models', () => {
  const { practice, blind } = split(plan, initialLesson)
  const maps = [...practice, ...blind, ...plan.training, ...plan.reference, ...plan.fresh]
  maps.forEach((w, i) =>
    assert.equal(
      maps.findIndex((v) => sameWorld(v, w)),
      i,
    ),
  )
  const before = structuredClone(original)
  const again = online(
    design(setup, worlds, { ...initialOptions, testSeed: 100 }),
    initialLesson,
    undefined,
    original,
  )
  assert.deepEqual(again.models, run.models)
  assert.deepEqual(again.curve, run.curve)
  assert.deepEqual(before, original)
  assert.notDeepEqual(again.rows.at(-1).world, run.rows.at(-1).world)
  assert.ok(
    holdout(setup.world, maps, run.models).every((w) => !practice.some((v) => sameWorld(w, v))),
  )
})
test('model import preserves final autonomous trials and rejects invalid online metadata', () => {
  const parsed = parseModel(JSON.stringify(rehearsal))
  for (const r of run.rows) {
    assert.deepEqual(
      evaluate(arena({ ...setup, world: r.world }), parsed.policy, parsed.config),
      r.trials[2],
    )
  }
  parsed.config.navigation.online.lr = -1
  assert.throws(() => parseModel(JSON.stringify(parsed)))
})
