import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { worlds, createProject, plan, scan, simulate, append } from '../src/platform/delivery.ts'
import { parseProject } from '../src/platform/project.ts'

const example = parseProject(readFileSync('research/example.json', 'utf8'))
const spec = example.robot
function python(p) {
  return spawnSync(
    'python3',
    [
      '-c',
      'from research.delivery import *; import sys; print(json.dumps(validate(json.load(sys.stdin))))',
    ],
    { input: JSON.stringify(p), encoding: 'utf8' },
  )
}
test('delivery contract is portable and minimum-cost playback is reproducible', () => {
  assert.deepEqual(example.world, worlds[0])
  assert.deepEqual(
    example.runs.map((r) => r.cost),
    [257, 223],
  )
  for (const w of worlds)
    for (let i = 0; i < 3; i++) {
      let p = createProject(w, {
        ...spec,
        suit: i,
        wheel: i,
        motor: 2 - i,
        sensor: i,
        power: 60 + i * 20,
      })
      for (const mode of ['map', 'sensor']) {
        const { run } = plan(p, mode)
        assert.ok(run.delivered)
        assert.equal(run.collisions, 0)
        p = append(p, run)
      }
      p = append(p, simulate(p, 'LLLDU', 'manual').run)
      const result = python(p)
      assert.equal(result.status, 0, result.stderr)
      const optimal = JSON.parse(result.stdout)
      assert.ok(optimal.cost <= plan(p, 'map').run.cost)
      assert.deepEqual(simulate(p, optimal.actions, 'python').run, optimal)
      assert.deepEqual(parseProject(JSON.stringify(append(p, optimal))).runs[0], optimal)
    }
  const best = JSON.parse(python(example).stdout)
  assert.equal(best.cost, 217)
  assert.equal(best.turns, 7)
})
test('ray stops at first obstacle, edges do not wrap, delivery requires the package', () => {
  const p = createProject({ ...example.world, start: 0, dock: 1, parcel: 2, blocks: [3] }, spec)
  assert.deepEqual(scan(p.world, 0, 4), [1, 2, 3, 11, 22, 33, 44])
  const { path, run } = simulate(p, 'LURRRDLU', 'manual')
  assert.equal(path[3].delivered, false)
  assert.equal(run.collisions, 3)
  assert.equal(run.delivered, true)
  assert.throws(() => simulate(p, 'RRLL', 'manual'))
  assert.throws(() => simulate(p, '?', 'manual'))
})
test('bad projects and altered telemetry are refused in both languages', () => {
  for (const change of [
    (p) => (p.world.start = 99),
    (p) => (p.world.blocks = [67, 79, 77, 89]),
    (p) => (p.format = 'v8'),
    (p) => (p.robot.motor = 8),
    (p) => (p.world.dock = p.world.parcel),
    (p) => (p.runs[0].delivered = 1),
    (p) => p.runs[1].cost++,
    (p) => (p.runs[0].actions = 'D'.repeat(257)),
    (p) => (p.world.name = ''),
    (p) => (p.robot.sensor = 1.8),
  ]) {
    const copy = structuredClone(example)
    change(copy)
    assert.throws(() => parseProject(JSON.stringify(copy)))
    assert.notEqual(python(copy).status, 0)
  }
})
